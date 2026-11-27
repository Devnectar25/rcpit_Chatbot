# RCPIT AI Assistant (Multilingual RAG in Node.js)

AI campus assistant for **R. C. Patel Institute of Technology (RCPIT), Shirpur** supporting **English, Hindi (हिन्दी), and Marathi (मराठी)**. A static chat frontend plus a high-performance Node.js serverless API built for local use or deployment on **Vercel**. Answers are strictly grounded in RCPIT's scraped knowledge base (Excel files in `docs/data/`), with strict guardrails preventing out-of-scope questions from being answered.

Official website: [https://www.rcpit.ac.in/](https://www.rcpit.ac.in/)

---

## Key Features

1. **Multilingual Conversation & System (English, Hindi, Marathi)**:
   - **Frontend UI Switcher**: One-click language switch between English, हिन्दी, and मराठी. Updates welcome cards, suggested questions, input placeholders, and status labels.
   - **Speech-to-Text Voice Input**: Automatically adapts the microphone speech recognition to the active language (`en-IN`, `hi-IN`, `mr-IN`) for seamless native voice chatting.
   - **Cross-Lingual RAG Bridge**: Automatically translates Hindi and Marathi student queries to English search keywords for vector retrieval, ensuring top-tier vector match against the knowledge base documents.
   - **Native Generation**: Responses are written in fluent, grammatically natural, respectful Hindi or Marathi (or English) strictly using RCPIT facts.
   - **Localized Guardrails & Greetings**: Greetings (नमस्ते / नमस्कार / Hello) and out-of-scope refusals are returned in the student's selected language.

2. **RAG (Retrieval-Augmented Generation) in Node.js**:
   - Custom in-memory vector store using fast Float32 cosine distance computation in Node.js.
   - Text embeddings via Google Gemini (`gemini-embedding-001`, 1536 dimensions).
   - Chat completion via OpenRouter (`google/gemini-2.5-flash`).

3. **RCPIT Knowledge Base (`docs/data/`)**:
   - Ingests `rcpit_scraped_data.xlsx` — an 8-sheet workbook (~3,775 rows) covering:
     - **Q&A_Knowledge_Base** (737 rows): Structured Q&A on admissions, fees, hostels, campus life, facilities, scholarships, etc.
     - **Scraped_Website_Data** (919 rows): Live-scraped pages from [rcpit.ac.in](https://www.rcpit.ac.in/) — departments, programs, news, events.
     - **Faculty_Directory** (182 faculty across 19 departments): Names, designations, qualifications, experience, and emails.
     - **Student_Placement_Records** (1,889 records): Student placements grouped by branch and batch, with company and package details.
     - **Courses_and_Intake**: B.Tech branches (CE, IT, ME, Civil, Electrical, E&TC, Chemical), MCA, Ph.D. programs with intake and details.
     - **Fee_and_Hostel_Structure**: Category-wise B.Tech fees (Open, OBC, SC/ST/NT/VJ), hostel charges, and mess fees.
     - **Placement_Highlights**: Top recruiters, highest package (Amazon ₹38 LPA), average packages, year-wise statistics.
     - **Contacts_and_Helplines**: Department phone numbers, email IDs, admission helpline, and office contacts.

4. **Strict Out-of-Scope Guardrails**:
   - Unrelated questions (coding challenges, general knowledge, math, other colleges) are blocked at both retrieval and prompt layers.
   - Zero hallucination: The assistant only answers queries supported by verified RCPIT context.
   - Graceful fallback: Redirects students to [rcpit.ac.in](https://www.rcpit.ac.in/) for queries beyond the knowledge base.

5. **Citations & Sources**:
   - Cites official source titles and URLs so students can verify information.

6. **Semantic Caching**:
   - Redis-based query cache (`rcpit:qa:` key prefix) for instant repeated-query responses.

---

## Quick Start (Local)

Requires **Node.js 20.6+**, a **Google Gemini API key**, and an **OpenRouter API key**.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env — set GEMINI_API_KEY, OPENROUTER_API_KEY, SESSION_SECRET

# 3. Ingest RCPIT knowledge base from docs/data/
npm run ingest

# 4. Start local development server
npm run dev            # http://localhost:3000
```

`npm run dev` starts `dev-server.js`, serving `public/` and executing the `api/` endpoints locally.

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | ✅ | Google Gemini API key (for embeddings via `gemini-embedding-001`) |
| `GEMINI_API_KEY_2` | Optional | Second Gemini key for round-robin rate-limit avoidance during ingest |
| `OPENROUTER_API_KEY` | ✅ | OpenRouter key for chat completions (`google/gemini-2.5-flash`) |
| `OPENROUTER_API_KEY_2` | Optional | Second OpenRouter key for fallback |
| `EMBEDDING_METHOD` | ✅ | Set to `gemini` to use Gemini embeddings |
| `SESSION_SECRET` | ✅ | Random secret for session signing |
| `REDIS_URL` | Optional | Redis connection URL for semantic caching |
| `RAG_TOP_K` | Optional | Number of top chunks to retrieve (default: 6) |
| `RAG_DISTANCE_THRESHOLD` | Optional | Cosine distance cutoff (default: 0.65) |
| `MAX_OUTPUT_TOKENS` | Optional | LLM max response tokens (default: 350) |

---

## Updating or Re-indexing the Knowledge Base

To re-index the RCPIT knowledge base from scratch:
```bash
npm run ingest -- --fresh
```

To resume from a partial run (using embed cache):
```bash
npm run ingest
```

Or target a specific file:
```bash
npm run ingest -- docs/data/rcpit_scraped_data.xlsx
```

This updates `data/vector_cache.bin` and `data/vector_meta.json`.

> **Note on Gemini Free Tier**: The free tier allows ~1,000 `batchEmbedContents` requests/day per key. With 1,967 chunks at 20 per batch = 99 API calls needed. Embedding across 2 keys keeps you well within daily quota. If you hit rate limits, the ingest script automatically waits and retries with backoff.

---

## Project Structure

```
docs/data/                    Source RCPIT Excel knowledge base
  rcpit_scraped_data.xlsx     8-sheet workbook (~3,775 rows) of RCPIT data
data/                         Vector index generated by scripts/ingest.js
  vector_cache.bin            Embeddings (float32, 1536 dimensions)
  vector_meta.json            Metadata and text for each chunk
  embed_cache.json            SHA-256-keyed embedding cache (prevents re-embedding)
public/                       Frontend web application
  index.html                  Chat interface with English/Hindi/Marathi language switcher & voice input
  login.html                  Admin sign-in page
  images/                     Logo assets
  js/                         Frontend JavaScript (components, constants)
api/                          Node.js serverless API endpoints
  chat.js                     POST { message, history, language } -> { answer, sources, language }
  health.js                   GET status and knowledge-base document count
  warmup.js                   GET, warms in-memory vector store
  _lib/                       Core RAG modules
    vectorStore.js            In-memory float32 cosine similarity engine
    rag.js                    RAG coordinator (multi-language retrieval, filtering, context assembly)
    llm.js                    Gemini + OpenRouter API client (multilingual, embeddings, completions)
    fallbackManager.js        Graceful fallback when primary LLM fails
    redisCache.js             Semantic query caching (Redis)
    auth.js                   Session authentication
scripts/
  ingest.js                   Multi-sheet Excel parser, semantic chunker, and embedding generator
dev-server.js                 Local development server
server.js                     Production server entry point
ecosystem.config.js           PM2 process config (app: rcpit-assistant)
vercel.json                   Vercel deployment configuration
docker-compose.yml            Docker Compose (rcpit-chatbot-app + rcpit-chatbot-redis)
```

---

## Deployment (Vercel)

```bash
vercel deploy
```

Set all environment variables in the Vercel dashboard. The `vercel.json` already includes `"includeFiles": "data/vector_*"` to bundle the vector index with the deployment.

> **Important**: Run `npm run ingest` locally first to generate `data/vector_cache.bin` and `data/vector_meta.json` before deploying — Vercel does not run the ingest script at deploy time.

---

## Sample Queries

| Query | Expected Response |
|---|---|
| "What courses are offered at RCPIT?" | B.Tech branches (CE, IT, ME, etc.), MCA, Ph.D. with intake details |
| "What is the highest placement package?" | Amazon ₹38 LPA |
| "Who is the Director of RCPIT?" | Prof. Dr. J. B. Patil |
| "What is the B.Tech fee for Open Category?" | ₹1,64,000 per year |
| "Tell me about Computer Engineering faculty" | HOD Dr. R. B. Wagh + roster |
| "RCPIT में प्रवेश कैसे होता है?" | Hindi response about MHT-CET admission process |
| "Who is Narendra Modi?" | Out-of-scope refusal (not RCPIT-related) |

---

## License

For internal use by R. C. Patel Institute of Technology, Shirpur.
