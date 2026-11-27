const vectorStore = require('./_lib/vectorStore');
const redisCache = require('./_lib/redisCache');
const fallbackManager = require('./_lib/fallbackManager');

module.exports = (req, res) => {
  let documents = null;
  try { documents = vectorStore.count(); } catch (err) { console.error('Vector store load error:', err); }

  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    knowledge_base_documents: documents,
    gemini_configured: fallbackManager.getGeminiKeys().length > 0,
    openrouter_configured: fallbackManager.getOpenRouterKeys().length > 0,
    cache: redisCache.getStats()
  });
};
