import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { ReviewSearchError, searchProductReviews } from "../reviewSearch";
import { analyzeReviewPages } from "../reviewAnalysis";
import { getAnalysisHistoryById, getFeedbackSummary, getRecentAnalysisHistory, saveAnalysisHistory, saveFeedback } from "../db";
import { issueAdminSession, isValidAdminSession } from "../admin";

function readTrimmed(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function isAdminRequest(req: express.Request): boolean {
  return isValidAdminSession(req.header("x-safepick-admin-token") ?? undefined);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  app.post("/api/reviews/search", async (req, res) => {
    const productName = typeof req.body?.productName === "string" ? req.body.productName.trim() : "";
    if (!productName || productName.length > 200) {
      return res.status(400).json({ error: "상품명을 1~200자 사이로 입력해 주세요." });
    }

    try {
      const result = await searchProductReviews(productName);
      return res.json(result);
    } catch (error) {
      if (error instanceof ReviewSearchError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error("[Reviews] Search route failed", error);
      return res.status(500).json({ error: "리뷰 검색 중 문제가 발생했습니다." });
    }
  });
  app.post("/api/reviews/analyze", async (req, res) => {
    const productName = readTrimmed(req.body?.productName, 200);
    const price = readTrimmed(req.body?.price, 80);
    if (!productName || productName.length > 200) {
      return res.status(400).json({ error: "상품명을 1~200자 사이로 입력해 주세요." });
    }

    try {
      const collection = await searchProductReviews(productName);
      const analysis = await analyzeReviewPages(productName, price, collection.pages);
      const result = { ...collection, price, analysis };
      let historyId: number | null = null;
      try {
        historyId = await saveAnalysisHistory({
          productName,
          price: price || null,
          safeScore: analysis.safeScore,
          suspiciousPercentage: analysis.suspiciousPercentage,
          resultJson: JSON.stringify(result),
        });
      } catch (historyError) {
        console.error("[Database] Failed to save analysis history", historyError);
      }
      return res.json({ ...result, historyId });
    } catch (error) {
      if (error instanceof ReviewSearchError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error("[Reviews] AI analysis failed", error);
      return res.status(502).json({ error: "웹 데이터 AI 분석에 실패했습니다. 잠시 후 다시 시도해 주세요." });
    }
  });
  app.get("/api/reviews/history", async (_req, res) => {
    try {
      return res.json({ items: await getRecentAnalysisHistory(6) });
    } catch (error) {
      console.error("[Database] Failed to read analysis history", error);
      return res.status(500).json({ error: "최근 분석 히스토리를 불러오지 못했습니다." });
    }
  });
  app.get("/api/reviews/history/:id", async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "올바른 히스토리 ID가 필요합니다." });
    try {
      const row = await getAnalysisHistoryById(id);
      if (!row) return res.status(404).json({ error: "해당 분석 히스토리를 찾지 못했습니다." });
      let result: unknown;
      try {
        result = JSON.parse(row.resultJson);
      } catch {
        return res.status(500).json({ error: "저장된 분석 결과를 읽지 못했습니다." });
      }
      return res.json({ id: row.id, productName: row.productName, price: row.price ?? "", analyzedAt: row.analyzedAt, result });
    } catch (error) {
      console.error("[Database] Failed to read analysis history item", error);
      return res.status(500).json({ error: "분석 히스토리를 불러오지 못했습니다." });
    }
  });
  app.post("/api/feedback", async (req, res) => {
    const productName = readTrimmed(req.body?.productName, 200);
    const price = readTrimmed(req.body?.price, 80);
    const detail = readTrimmed(req.body?.detail, 2000);
    const satisfaction = req.body?.satisfaction === "positive" || req.body?.satisfaction === "negative" ? req.body.satisfaction : "";
    if (!productName || !satisfaction) return res.status(400).json({ error: "상품명과 만족도를 확인해 주세요." });
    try {
      const id = await saveFeedback({ productName, price: price || null, satisfaction, detail: detail || null });
      return res.status(201).json({ id });
    } catch (error) {
      console.error("[Database] Failed to save feedback", error);
      return res.status(500).json({ error: "피드백 저장에 실패했습니다." });
    }
  });
  app.post("/api/admin/auth", (req, res) => {
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const token = issueAdminSession(password);
    if (!token) return res.status(401).json({ error: "비밀번호가 올바르지 않습니다." });
    return res.json({ token });
  });
  app.get("/api/admin/feedback", async (req, res) => {
    if (!isAdminRequest(req)) return res.status(401).json({ error: "관리자 인증이 필요합니다." });
    try {
      return res.json(await getFeedbackSummary());
    } catch (error) {
      console.error("[Database] Failed to read feedback", error);
      return res.status(500).json({ error: "피드백 목록을 불러오지 못했습니다." });
    }
  });
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
