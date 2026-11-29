import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { hmacSha256Hex, igualSeguro, pesosACentavos } from "./util.ts";

Deno.test("pesosACentavos sin errores de float", () => {
  assertEquals(pesosACentavos("0.1"), 10);
  assertEquals(pesosACentavos("19.99"), 1999);
  assertEquals(pesosACentavos("1100"), 110000);
  assertEquals(pesosACentavos(250.5), 25050);
  assertThrows(() => pesosACentavos("1.999"));
  assertThrows(() => pesosACentavos("-5"));
});

Deno.test("firma HMAC conocida", async () => {
  // echo -n 'hola' | openssl dgst -sha256 -hmac 'secreto'
  assertEquals(
    await hmacSha256Hex("secreto", "hola"),
    "066c767a010a01db3c26a63892788142a7add13214edfb9d6fb63a38cb2c1cce",
  );
  assertEquals(igualSeguro("abc", "abc"), true);
  assertEquals(igualSeguro("abc", "abd"), false);
});
