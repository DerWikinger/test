import test from "node:test";
import assert from "node:assert/strict";
import { isHoneypotFilled, validateLeadInput } from "../src/validation/lead.ts";

const validBody = {
  name: "  Анна  ",
  email: "  Anna@Example.COM ",
  message: "  Здравствуйте  ",
};

test("accepts and normalizes a valid lead", () => {
  const result = validateLeadInput(validBody);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.name, "Анна");
  assert.equal(result.value.email, "anna@example.com");
  assert.equal(result.value.message, "Здравствуйте");
});

test("rejects a missing or blank name", () => {
  for (const body of [{ email: "a@b.co" }, { name: "   ", email: "a@b.co" }]) {
    const result = validateLeadInput(body);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.errors[0]?.field, "name");
    assert.equal(result.errors[0]?.code, "required");
  }
});

test("rejects a missing or invalid email", () => {
  for (const email of [undefined, "", "a", "a@b", "a@b.", "a b@c.co"]) {
    const result = validateLeadInput({ name: "Анна", email });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.errors[0]?.field, "email");
  }
});

test("rejects values over the length limits", () => {
  const name = validateLeadInput({
    name: "я".repeat(101),
    email: "a@b.co",
  });
  assert.equal(name.ok, false);
  if (!name.ok) assert.equal(name.errors[0]?.code, "too_long");

  const message = validateLeadInput({
    name: "Анна",
    email: "a@b.co",
    message: "я".repeat(2001),
  });
  assert.equal(message.ok, false);
  if (!message.ok) assert.equal(message.errors[0]?.code, "too_long");
});

test("rejects non-object bodies and non-string fields", () => {
  for (const body of [null, [], "text", 42]) {
    const result = validateLeadInput(body);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.errors[0]?.field, "body");
  }

  const result = validateLeadInput({ name: 42, email: "a@b.co" });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errors[0]?.code, "invalid_type");
});

test("rejects email over 254 characters and nested objects", () => {
  const email = validateLeadInput({
    name: "Анна",
    email: `${"a".repeat(250)}@b.co`,
  });
  assert.equal(email.ok, false);
  if (!email.ok) {
    assert.equal(email.errors[0]?.field, "email");
    assert.equal(email.errors[0]?.code, "too_long");
  }

  const nested = validateLeadInput({
    name: { first: "Анна" },
    email: "a@b.co",
  });
  assert.equal(nested.ok, false);
  if (!nested.ok) {
    assert.equal(nested.errors[0]?.field, "name");
    assert.equal(nested.errors[0]?.code, "invalid_type");
  }
});

test("rejects an oversized requestId", () => {
  const result = validateLeadInput({
    ...validBody,
    requestId: "x".repeat(65),
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errors[0]?.field, "requestId");
});

test("detects a filled honeypot", () => {
  assert.equal(isHoneypotFilled({}), false);
  assert.equal(isHoneypotFilled({ hpField: "" }), false);
  assert.equal(isHoneypotFilled({ hpField: "   " }), false);
  assert.equal(isHoneypotFilled({ hpField: "bot" }), true);
  assert.equal(isHoneypotFilled({ hpField: 1 }), true);
});
