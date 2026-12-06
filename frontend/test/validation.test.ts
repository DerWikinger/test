import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeLeadForm,
  validateLeadForm,
} from "../src/lib/validation.ts";

test("accepts and normalizes a valid form", () => {
  const values = {
    name: "  Анна ",
    email: " Anna@Example.COM ",
    message: "  Привет ",
  };

  assert.deepEqual(validateLeadForm(values), {});
  assert.deepEqual(normalizeLeadForm(values), {
    name: "Анна",
    email: "anna@example.com",
    message: "Привет",
  });
});

test("requires name and email", () => {
  assert.deepEqual(validateLeadForm({ name: "  ", email: "", message: "" }), {
    name: "nameRequired",
    email: "emailRequired",
  });
});

test("rejects overlong values", () => {
  assert.deepEqual(
    validateLeadForm({
      name: "я".repeat(101),
      email: "a@b.co",
      message: "",
    }),
    { name: "nameTooLong" },
  );

  assert.deepEqual(
    validateLeadForm({
      name: "Анна",
      email: `${"a".repeat(250)}@b.co`,
      message: "",
    }),
    { email: "emailTooLong" },
  );

  assert.deepEqual(
    validateLeadForm({
      name: "Анна",
      email: "a@b.co",
      message: "я".repeat(2001),
    }),
    { message: "messageTooLong" },
  );
});

test("rejects an invalid email format", () => {
  for (const email of ["a", "a@b", "a@b.", "a b@c.co"]) {
    assert.deepEqual(
      validateLeadForm({ name: "Анна", email, message: "" }),
      { email: "emailInvalid" },
    );
  }
});
