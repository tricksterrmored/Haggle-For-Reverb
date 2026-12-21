# Haggle

Haggle is a buying agent. Tell it what you want and your budget. It finds
listings, chats with sellers, answers their messages, makes offers and brings
you the best deal to approve.

The app is a normal Next.js server with a local SQLite database. It does not
need Freebuff to run.

## What you need

- Node.js 24 or newer (the database uses the built-in `node:sqlite` module).
- An AI model, with one of these options:
  - **Run it yourself (free, no request limits):** Ollama or any
    OpenAI-compatible server with an open-weight model. See
    [Run the AI on your own machine](#run-the-ai-on-your-own-machine-free-no-request-limits).
    For `gpt-oss:20b` you need about 16 GB of memory. A GPU is faster, but it
    is not required.
  - **Hosted free tier:** a free Groq API key from
    <https://console.groq.com/keys>. Groq has a daily request limit.
- Optional: a Reverb API token for live offers. Without it, Reverb missions run
  in practice mode: real Reverb listings, simulated sellers, nothing sent to
  Reverb and nothing bought.

## Run it with a hosted key

```bash
npm ci
cp .env.example .env.local   # then put your GROQ_API_KEY in .env.local
npm run build
npm start
```

Open <http://localhost:3000>. The server listens on `0.0.0.0` and uses `PORT`
(default `3000`). Set environment variables in the shell or in `.env.local`.

## Run the AI on your own machine (free, no request limits)

This is the self-hosted option. The model runs on hardware you control. It
needs no API key and has no per-message fee or daily request cap. Once the
model is downloaded, it works without an internet connection. Haggle keeps the
same prompts, rules and budget guardrails.

1. Install Ollama from <https://ollama.com/download> (free).
2. Download the model (about 14 GB):

   ```bash
   ollama pull gpt-oss:20b
   ```

3. Start Ollama with a context window large enough for Haggle's prompts.
   On smaller GPUs Ollama defaults to 4k tokens, which can cut prompts off:

   ```bash
   OLLAMA_CONTEXT_LENGTH=16384 ollama serve
   ```

   If you use the Ollama desktop app, set the context length to 16384 in its
   settings and restart it.

4. In `.env.local`, set:

   ```bash
   LLM_PROVIDER=local
   LOCAL_LLM_URL=http://127.0.0.1:11434/v1
   LOCAL_LLM_MODEL=gpt-oss:20b
   ```

   Then run `npm run build` and `npm start`. While `LLM_PROVIDER=local` is set,
   Haggle ignores `GROQ_API_KEY` and `BASETEN_API_KEY`. You can delete them
   from `.env.local` if you do not need them.

To use another Ollama model, change `LOCAL_LLM_MODEL` to its Ollama name. To
use vLLM, llama.cpp server or LM Studio, set `LOCAL_LLM_URL` to its
OpenAI-compatible URL (usually ending in `/v1`) and `LOCAL_LLM_MODEL` to the
served model name. If that server needs a key, set `LOCAL_LLM_API_KEY`.

| Model | Download | Memory | Notes |
| --- | --- | --- | --- |
| `gpt-oss:20b` | about 14 GB | about 16 GB RAM or GPU memory | Default. Same model family as the hosted setup. CPU works too, but it is slower. |
| `gpt-oss:120b` | about 65 GB | 80 GB GPU, or 60+ GB unified memory | Closest to the hosted 120b model. |
| Smaller models (for example `qwen3:4b`) | 2 to 5 GB | about 8 GB RAM | Runs on lighter machines. Quality is lower and was not tested with these prompts. |

### What "free" means here

- Ollama is free to use, and `gpt-oss` is free to download and run. The
  `gpt-oss` weights are under the Apache 2.0 license: commercial use, changes,
  fine-tuning and redistribution are allowed, with no request cap or revenue
  threshold. Keep the license notices when you redistribute the model.
- Hardware and electricity cost money. A cloud GPU server also costs money.
- You do not get exclusive ownership of the weights; anyone can download the
  same model. To get a model that is uniquely yours, fine-tune an open-weight
  model on your own examples (the license allows it), or train your own model
  from scratch (expensive).
- For a Reverb-scale service, Reverb (or you) can serve the same open-weight
  model on your own GPUs with vLLM. Haggle only needs an OpenAI-compatible URL,
  so there is no outside API provider and no daily request cap.
- Local replies can be slow on a CPU-only machine. One reply may wait up to
  `LOCAL_LLM_TIMEOUT_MS` (default 120000 ms, two minutes) before the app uses
  its plain fallback message.

### Docker Compose (app and Ollama together)

```bash
docker compose up -d --build
docker compose exec ollama ollama pull gpt-oss:20b
```

Open <http://localhost:3000>. The first start builds the app; the second
command downloads the model into the `ollama-models` volume. On an NVIDIA GPU,
install the NVIDIA Container Toolkit and uncomment the `deploy` block under the
`ollama` service in `docker-compose.yml`.

## Run it with Docker (hosted key)

```bash
docker build -t haggle .
docker run -d --name haggle -p 3000:3000 \
  -e GROQ_API_KEY=your_key_here \
  -v haggle-data:/app/data \
  haggle
```

The volume keeps your missions and chats. Without a volume, data is lost when
the container is replaced.

## Put it on a host

Use any host that runs a long-lived Node server or Docker container and gives
you a persistent disk. Mount the disk at `/app/data` (or set `HAGGLE_DB_PATH` to
a path on it). Set either `GROQ_API_KEY` (hosted) or `LLM_PROVIDER=local` with
`LOCAL_LLM_URL` (your own server). For local AI on a host, pick a machine with
enough memory or a GPU. Running `gpt-oss:20b` on a CPU-only host is slow.

Render example:

1. Push this folder to a Git repository you own.
2. In Render, create a new Web Service from that repository and choose the
   Docker runtime.
3. Add an environment variable `GROQ_API_KEY` with your key (or the local AI
   variables).
4. Add a disk mounted at `/app/data`.
5. Deploy and open the service URL.

Notes:

- A disk on Render is a paid add-on on most plans. Check current pricing.
- Serverless hosts such as Vercel do not keep a local SQLite file between
  requests. This app needs a disk or a long-running server.
- To keep old missions from another copy of the app, copy its `data/haggle.db`
  file onto the disk as `/app/data/haggle.db` before first start.

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `LLM_PROVIDER` | No | `local` uses your own server and ignores hosted keys. `groq` or `baseten` forces that hosted provider. Unset: uses local settings if present, then Groq, then Baseten. |
| `LOCAL_LLM_URL` | No | OpenAI-compatible URL of your own server. Default `http://127.0.0.1:11434/v1` when `LLM_PROVIDER=local`. Setting it also turns local AI on when `LLM_PROVIDER` is empty. |
| `LOCAL_LLM_MODEL` | No | Model name on your server. Default `gpt-oss:20b`. |
| `LOCAL_LLM_SIM_MODEL` | No | Optional separate model for practice sellers. Defaults to `LOCAL_LLM_MODEL`. |
| `LOCAL_LLM_API_KEY` | No | Only needed if your local server asks for a key. Local Ollama ignores it. |
| `LOCAL_LLM_TIMEOUT_MS` | No | Wait time for one local reply in milliseconds. Default `120000`. |
| `GROQ_API_KEY` | No | Free hosted Groq key. Used when local AI is not selected. Without any AI, the app uses plain fallback messages. |
| `GROQ_MODEL_ID` | No | Buyer AI model on Groq. Default `openai/gpt-oss-120b`. |
| `GROQ_SIM_MODEL_ID` | No | Practice seller model on Groq. Default `openai/gpt-oss-20b` (separate free quota). |
| `GROQ_API_URL` | No | Groq API base URL. |
| `BASETEN_API_KEY` | No | Paid fallback, used only when no local AI or Groq key is configured. |
| `REVERB_API_TOKEN` | No | Turns on live Reverb offers. Without it, Reverb is practice only. |
| `PORT` | No | Server port. Default `3000`. |
| `HAGGLE_DB_PATH` | No | SQLite file path. Default `./data/haggle.db`. |

## Seller mode (test the AI buyer)

Open **Menu → Seller mode** in the app, or go to `/seller`. Here you play the
seller and the AI plays the buyer. Each **New chat** picks a practice item and
the AI makes an offer. Reply with anything: name a price, ask questions, refuse
or try to trick it. The AI reads the whole chat and writes its own answer with
the same brain and guardrails as real missions.

The test info panel shows the asking price and the AI's offers. Open "Show the
AI's hidden limits" to see the target price and the hard limit. The AI never
offers or accepts more than the hard limit. A test chat ends when you accept
the AI's offer (with the button or a typed message like "deal at $480"), when
the AI accepts a price you named, or when you click **End chat**.

Test chats stay in memory only. They are not saved to the database, they are
lost when the server restarts, and they never contact Reverb.

## How the agent talks

The buyer AI reads the listing, the recent chat and the seller's latest message.
It writes the next reply itself, like a person would. It can answer questions,
ask for details, refuse unsafe payment requests, hold its offer or raise it.
Hard rules are checked in code after every draft: the buyer never offers or
accepts more than the allowed maximum, never reveals that maximum, never agrees
to unsafe payment or extra fees, and never invents dollar amounts. If a draft
breaks a rule, the AI gets one chance to fix it. If the AI is busy or offline, a
single plain fallback message is used.

Practice sellers also write their own replies with AI, so the buyer faces
varied messages. When the seller AI is unavailable, scripted seller lines are
used instead.

Free Groq plans have daily request limits. When the limit is reached, the app
keeps working with the plain fallback messages until the limit resets. With
local AI there is no daily request limit; reply speed depends on your hardware.
