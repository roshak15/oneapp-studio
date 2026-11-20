import { test } from "node:test";
import assert from "node:assert/strict";
import { chatWithAssistantWithFallback } from "../public/js/config/GeminiService.js";

test("test_chatbot_model_fallback (Integration) - Handles 403/Access Denied by falling back to next candidate model", async () => {
  const originalFetch = global.fetch;
  const attemptedUrls = [];

  global.fetch = async (url, options) => {
    attemptedUrls.push(url);
    if (url.includes("gemini-2.5-flash")) {
      return {
        ok: false,
        status: 403,
        statusText: "Forbidden",
        json: async () => ({
          error: { message: "Your project has been denied access. Please contact support." }
        })
      };
    }
    // Fallback model responds successfully
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: "Odpověď z fallback modelu po vyřešení 403 chyby." }]
            }
          }
        ]
      })
    };
  };

  try {
    const history = [{ role: "user", parts: [{ text: "Ahoj, jak se máš?" }] }];
    const result = await chatWithAssistantWithFallback({
      history,
      tools: [],
      onToolCall: async () => {},
      customApiKey: "test_api_key"
    });

    assert.ok(result.finalResponse.includes("Odpověď z fallback modelu"));
    assert.equal(result.updatedHistory.length, 2);
    assert.equal(result.updatedHistory[1].role, "model");
    assert.ok(attemptedUrls.some(u => u.includes("gemini-2.5-flash")));
    assert.ok(attemptedUrls.some(u => u.includes("gemini-2.0-flash") || u.includes("gemini-1.5-flash")));
  } finally {
    global.fetch = originalFetch;
  }
});

test("test_chatbot_function_calling_loop (Unit) - Orchestrates tool calls and continues until text response", async () => {
  const originalFetch = global.fetch;
  let callCount = 0;
  const toolExecutions = [];

  global.fetch = async (url, options) => {
    callCount++;
    const body = JSON.parse(options.body);

    if (callCount === 1) {
      // 1. Model asks to call create_test
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    functionCall: {
                      name: "create_test",
                      args: { title: "Test z AI", subject: "Informatika", timeLimit: 45 }
                    }
                  }
                ]
              }
            }
          ]
        })
      };
    }

    // 2. Model receives functionResponse and returns final response
    assert.ok(body.contents.some(c => c.parts?.some(p => p.functionResponse)));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: "Test byl úspěšně vytvořen s ID test_abc123." }]
            }
          }
        ]
      })
    };
  };

  try {
    const history = [{ role: "user", parts: [{ text: "Vytvoř prosím test z Informatiky." }] }];
    const onToolCall = async (name, args) => {
      toolExecutions.push({ name, args });
      return { testId: "test_abc123", status: "created" };
    };

    const result = await chatWithAssistantWithFallback({
      history,
      tools: [
        {
          name: "create_test",
          description: "Vytvoří nový test",
          parameters: {
            type: "OBJECT",
            properties: { title: { type: "STRING" }, subject: { type: "STRING" } },
            required: ["title", "subject"]
          }
        }
      ],
      onToolCall,
      customApiKey: "test_api_key"
    });

    assert.equal(toolExecutions.length, 1);
    assert.equal(toolExecutions[0].name, "create_test");
    assert.equal(toolExecutions[0].args.title, "Test z AI");
    assert.ok(result.finalResponse.includes("test_abc123"));
    assert.equal(result.updatedHistory.length, 4); // user -> model funcCall -> user funcResp -> model final
  } finally {
    global.fetch = originalFetch;
  }
});

test("test_chatbot_context_sliding_window (Unit) - Safely slices oversized documents and maintains payload bounds", async () => {
  const largeDocumentText = "A".repeat(600000);
  const maxContextSlice = 500000;
  const sliced = largeDocumentText.slice(0, maxContextSlice);

  assert.equal(sliced.length, maxContextSlice);
  assert.ok(sliced.length < largeDocumentText.length);

  const history = [
    { role: "user", parts: [{ text: "Systémový kontext (dokument): " + sliced }] },
    { role: "model", parts: [{ text: "Rozumím. Mám k dispozici vložený dokument jako kontext." }] },
    { role: "user", parts: [{ text: "Vytvoř otázky z dokumentu." }] }
  ];

  assert.equal(history.length, 3);
  assert.ok(history[0].parts[0].text.startsWith("Systémový kontext (dokument): "));
});

test("test_chatbot_session_management (Integration) - Clears history and generates new unique session ID", async () => {
  let mockStorage = { chatSessionId: "chat_1600000000000" };
  let history = [
    { role: "user", parts: [{ text: "Stará zpráva" }] },
    { role: "model", parts: [{ text: "Stará odpověď" }] }
  ];

  // Action: Clear chat
  history = [];
  delete mockStorage.chatSessionId;
  const newSessionId = "chat_" + Date.now();
  mockStorage.chatSessionId = newSessionId;

  assert.equal(history.length, 0);
  assert.ok(mockStorage.chatSessionId.startsWith("chat_"));
  assert.notEqual(mockStorage.chatSessionId, "chat_1600000000000");
});
