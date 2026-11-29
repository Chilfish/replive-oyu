import * as fs from "node:fs";
import { decodeWire, renderWire, schemaSignature } from "../src/wire";

const dir = "I:/dev/replive/scripts/data";
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".bin"));
for (const f of files) {
  const buf = new Uint8Array(fs.readFileSync(`${dir}/${f}`));
  const node = decodeWire(buf);
  console.log(`\n##### ${f}  ${buf.length}B  complete=${node.complete}`);
  console.log("sig:", schemaSignature(node));
  if (f === "ListChatMessagesOfJoinedChatRooms0.bin" || f === "ListChatMessagesOfJoinedChatRooms1.bin" || f === "data.bin") {
    console.log(renderWire(node).split("\n").slice(0, 120).join("\n"));
  }
}
