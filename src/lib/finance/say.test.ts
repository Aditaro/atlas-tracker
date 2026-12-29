import { describe, expect, it } from "vitest";
import { formatMoney, parseMoneyOrNull } from "@/lib/money";
import { accountFor, readMoney, withoutSource } from "./say";

const TODAY = "2026-12-24"; // a Thursday
const NAMES = ["HDFC", "ICICI Savings", "HDFC Regalia", "Cash"];
const said = (text: string) => { const { amount, what, source, tags, date } = readMoney(text, TODAY, NAMES); return [amount, what, source && [source.word, source.kind].filter(Boolean).join(" "), tags.join(), date === TODAY ? "" : date]; };
const amount = (text: string) => readMoney(text, TODAY).amount;

describe("readMoney", () => {
  it("reads it the way you'd say it", () => {
    expect(said("today groceries 975 rupees from salary")).toEqual(["975", "Groceries", "bank", "", ""]);
    expect(said("Groceries 1,250.50 from credit card #home #किराना")).toEqual(["1250.50", "Groceries", "card", "home,किराना", ""]);
    expect(said("yesterday spent ₹40 on chai with cash")).toEqual(["40", "Chai", "cash", "", "2026-12-23"]);
    expect(said("975 for groceries")).toEqual(["975", "Groceries", null, "", ""]);
    expect(said("paid 200 to Ravi for lunch")).toEqual(["200", "To Ravi for lunch", null, "", ""]);
    expect(said("groceries 975 card")).toEqual(["975", "Groceries", "card", "", ""]);
  });
  it("tells the amount from the other numbers", () => {
    const cases: [string, string][] = [
      ["₹975 rice 2 kg", "975"], ["paid ₹200 for 3 coffees", "200"], ["paid 200 for 3 coffees", "200"], ["spent rs 500 on 2 shirts", "500"], ["rs.975 petrol", "975"], ["₹975/- petrol", "975"],
      ["lunch 300 at 9 pm", "300"], ["uber 230 at 9 pm", "230"], ["rent 15000 for december 2026", "15000"], ["2 eggs 40", "40"], ["7up 20", "20"], ["2 l milk 120", "120"], ["milk 120 2l", "120"],
      ["whey 1.5k", "1500"], ["salary 85 k", "85000"], ["laptop 1.5 lakh", "150000"], ["laptop ₹2.5L", "250000"], ["flat 1cr", "10000000"], ["rent 15000 flat 302", "15000"], ["groceries 975.", "975"], ["100 sheets of paper 60", "60"], ["iphone 15 79900", "79900"],
      ["rent 15000 december", "15000"], ["salary 85000 dec", "85000"], ["dinner 800 friends", "800"], ["dinner 3 friends 800", "800"], ["12 december lunch 300", "300"], ["petrol 5l 500", "500"],
    ];
    for (const [text, is] of cases) expect([text, amount(text)]).toEqual([text, is]);
    for (const text of ["", "groceries", "#", "rice 2 kg", "petrol 5l", "petrol 5L", "milk 2l", "dinner 3 friends", "7up", "9.305", "0"]) expect([text, amount(text)]).toEqual([text, null]);
  });
  it("knows which day", () => {
    const day = (text: string) => { const s = readMoney(text, TODAY); return [s.date, s.what, s.amount]; };
    expect(day("day before yesterday dinner 800")).toEqual(["2026-12-22", "Dinner", "800"]);
    expect(day("dinner on friday 800")).toEqual(["2026-12-18", "Dinner", "800"]);
    expect(day("dinner 800 last thursday")).toEqual(["2026-12-17", "Dinner", "800"]);
    expect(day("2 days ago dinner 800")).toEqual(["2026-12-22", "Dinner", "800"]);
    expect(day("lunch 300 on 12 dec")).toEqual(["2026-12-12", "Lunch", "300"]);
    expect(day("flight 5000 on 12 jan")).toEqual([TODAY, "Flight on 12 jan", "5000"]); // still to come
    expect(readMoney("lunch 300 on 30 dec", "2026-01-05").date).toBe("2025-12-30");
  });
  it("finds the account you meant, or says there isn't one", () => {
    const accounts = [{ name: "HDFC", type: "checking" }, { name: "ICICI Savings", type: "savings" }, { name: "HDFC Regalia", type: "credit_card" }];
    const from = (text: string) => { const s = readMoney(text, TODAY, accounts.map((a) => a.name)).source; return s && (accountFor(s, accounts)?.name ?? "none"); };
    expect(["groceries 975 from HDFC card", "975 from sbi card", "975 using card", "groceries 975 on card", "petrol 500 on regalia"].map(from)).toEqual(Array(5).fill("HDFC Regalia"));
    expect(["groceries 975 from hdfc", "groceries 975 from salary", "groceries 975 from salary account", "975 upi", "975 from debit card"].map(from)).toEqual(Array(5).fill("HDFC"));
    expect(["975 from icici", "975 with cash", "975 from amazon", "gift card 500", "500 gift card"].map(from)).toEqual(["ICICI Savings", "none", null, null, null]);
    expect(withoutSource("groceries 975 from hdfc card #home", ["HDFC"])).toBe("groceries 975 #home");
  });
  it("reads back any amount, however it is written", () => {
    for (let i = 0; i < 500; i++) {
      const minor = 1 + Math.floor(Math.random() * 999_999_999), text = formatMoney(minor, { currency: "INR" });
      for (const line of [`rent ${text}`, `${text} rent`, `rent ${text} from card #home`]) expect([line, parseMoneyOrNull(readMoney(line, TODAY).amount ?? "", { decimals: 2 })]).toEqual([line, minor]);
    }
  });
});

describe("commas", () => {
  it.each([["lunch 12,50", "12.50"], ["lunch 1,250", "1250"], ["rent 1,25,000", "125000"]])("%s is %s", (line, amount) => expect(readMoney(line, "2026-12-29").amount).toBe(amount));
});
