const ALPHABET = "234567abcdefghijklmnopqrstuvwxyz";

/** A record key made from the time, as AT Protocol wants for most shared record types. */
export function newTid(now = Date.now()): string {
  const [micros, clock] = crypto.getRandomValues(new Uint16Array(2));
  let value = (BigInt(now * 1000 + (micros! % 1000)) << 10n) | BigInt(clock! & 1023);
  let text = "";
  for (let i = 0; i < 13; i += 1) {
    text = ALPHABET[Number(value & 31n)] + text;
    value >>= 5n;
  }
  return text;
}
