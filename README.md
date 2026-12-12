# AI Hub Web

Arabic, responsive AI chat interface for local Ollama and OpenAI-compatible cloud APIs.

## Run locally

Serve this directory over HTTP (opening `index.html` directly may prevent API requests):

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`, then configure the provider from **إعدادات الاتصال**.

For Ollama, allow the page origin through CORS:

```bash
OLLAMA_ORIGINS=http://localhost:8000 ollama serve
```

## Privacy and deployment

Chat history and non-secret settings are stored in browser local storage. The cloud API key stays in session storage and is sent directly from the browser to the configured provider. GitHub Pages serves this static frontend only; it does not host an AI model or proxy API requests. Do not use a cloud API key on shared devices or publish it in source code.

GitHub Pages is deployed automatically from the `main` branch.
