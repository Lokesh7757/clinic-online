import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { hash } from "bcryptjs";
import mongoose from "mongoose";
import { connectMongoDB } from "../src/lib/mongodb";
import User from "../src/models/User";

function hiddenInput(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || !stdin.setRawMode) {
      reject(new Error("Run this command in an interactive terminal to enter the password without echo."));
      return;
    }
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      stdout.write("\n");
    };
    const onData = (key: string) => {
      if (key === "\u0003") { cleanup(); reject(new Error("Cancelled.")); return; }
      if (key === "\r" || key === "\n") { cleanup(); resolve(value); return; }
      if (key === "\u007f" || key === "\b") { value = value.slice(0, -1); return; }
      if (key >= " ") value += key;
    };
    stdin.on("data", onData);
  });
}

async function main() {
  await connectMongoDB();
  const readline = createInterface({ input: stdin, output: stdout });
  try {
    if (await User.exists({ isPrimaryDoctor: true })) throw new Error("A primary doctor account already exists.");
    const name = (await readline.question("Doctor name: ")).trim();
    const email = (await readline.question("Doctor email: ")).trim().toLowerCase();
    readline.close();
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new Error("A name and valid email are required.");
    const password = await hiddenInput("Password (minimum 12 characters): ");
    if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) throw new Error("Password must be at least 12 characters and no more than 72 UTF-8 bytes.");
    await User.create({ name, email, passwordHash: await hash(password, 12), isPrimaryDoctor: true });
    stdout.write(`Doctor account created for ${email}.\n`);
  } finally {
    readline.close();
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Account provisioning failed.";
  console.error(message);
  process.exitCode = 1;
});
