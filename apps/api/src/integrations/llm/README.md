# LLM — OpenRouter

OpenRouter gives you access to hundreds of models (OpenAI, Anthropic, Meta, Google, etc.) through a single API key.

## Setup

1. Sign up at https://openrouter.ai
2. Add credits (or use free models to start)
3. Create an API key at https://openrouter.ai/keys
4. Add to your `.env`:
   ```
   OPENROUTER_API_KEY=sk-or-your-api-key
   ```

## Usage

### Simple prompt

```ts
import { ask } from "./integrations/llm";

const answer = await ask("What is the capital of France?");
```

### Conversation with message history

```ts
import { chat } from "./integrations/llm";

const response = await chat([
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "Summarize this article: ..." },
]);
```

### Using different models

```ts
import { ask } from "./integrations/llm";

// Use Claude
const response = await ask("Explain monads", {
  model: "anthropic/claude-sonnet-4",
});

// Use a free model
const response2 = await ask("Hello", {
  model: "meta-llama/llama-3-8b-instruct:free",
});
```

## Available models

Browse all models at https://openrouter.ai/models. Some popular options:

| Model | ID | Notes |
|---|---|---|
| GPT-4o Mini | `openai/gpt-4o-mini` | Cheap, fast, good default |
| Claude Sonnet | `anthropic/claude-sonnet-4` | Strong reasoning |
| Llama 3 8B | `meta-llama/llama-3-8b-instruct:free` | Free tier |

## Notes

- OpenRouter uses the OpenAI-compatible API format
- Pricing varies per model — check https://openrouter.ai/models
- Free models are available for development and testing
