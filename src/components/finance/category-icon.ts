import {
  ArrowLeftRight, Banknote, BookOpen, Bike, Car, Clapperboard, Coffee, CreditCard, Droplets, Dumbbell, Fuel, Gamepad2, Gift, GraduationCap, HandCoins, HeartPulse, House, Landmark,
  Laptop, PawPrint, Percent, PiggyBank, Pill, Plane, Receipt, Repeat, Scissors, ShieldCheck, Shirt, ShoppingBag, ShoppingBasket, Smartphone, TrainFront, TrendingUp, Utensils, Wallet, Wifi, Wrench, Zap,
  type LucideIcon,
} from "lucide-react";
import type { AccountType } from "@/lib/finance/shared";

/** Whole words, the narrow ones first: "phone bill" is a phone, and "gym membership" is a gym. */
const ICONS: [RegExp, LucideIcon][] = ([
  ["transfers?", ArrowLeftRight],
  ["salary|stipend|payday|wages?|income|freelance", Banknote],
  ["interest|cashback|dividends?", Percent],
  ["tax(es)?", Landmark],
  ["sips?|invest(ing|ments?|ed)?|(mutual|index) funds?|stocks?|shares|nifty|ppf|nps", TrendingUp],
  ["savings?", PiggyBank],
  ["loans?|emis?|lent|borrowed", HandCoins],
  ["insurance|lic", ShieldCheck],
  ["groceries|grocery|supermarket|vegetables|veggies|fruits?|milk|blinkit|zepto|bigbasket|instamart", ShoppingBasket],
  ["coffee|chai|tea|cafes?|starbucks", Coffee],
  ["eating out|dining|restaurants?|food|meals?|lunch|dinner|breakfast|snacks?|takeaway|swiggy|zomato", Utensils],
  ["protein|whey|creatine|supplements?|gym|fitness|sports?|workouts?", Dumbbell],
  ["petrol|diesel|fuel", Fuel],
  ["taxis?|cabs?|auto|uber|ola|rapido|cars?|parking|toll", Car],
  ["cycling|bikes?", Bike],
  ["flights?|travel|trips?|holidays?|vacation|hotels?", Plane],
  ["trains?|rail|metro|tube|bus|transport|commute", TrainFront],
  ["netflix|streaming|movies?|cinema|films?|events?|entertainment|hotstar|prime", Clapperboard],
  ["software|apps?|laptop|electronics|gadgets?", Laptop],
  ["phone|mobile|recharge|jio|airtel", Smartphone],
  ["broadband|internet|wifi", Wifi],
  ["water", Droplets],
  ["electricity|energy|power|gas|utilities|utility", Zap],
  ["subscriptions?|memberships?|spotify", Repeat],
  ["rent|housing|house|home|mortgage|furniture", House],
  ["repairs?|maintenance|services?", Wrench],
  ["pharmacy|medicines?|meds", Pill],
  ["health|medical|doctors?|dentist|hospital|physio", HeartPulse],
  ["clothes|clothing|shoes", Shirt],
  ["haircut|salon|grooming|beauty|personal care", Scissors],
  ["books?|stationery", BookOpen],
  ["education|courses?|fees|tuition|school|college", GraduationCap],
  ["games?|gaming|fun|hobby|hobbies", Gamepad2],
  ["gifts?|donations?|charity", Gift],
  ["pets?|dog|cat|vet", PawPrint],
  ["shopping|amazon|flipkart|myntra", ShoppingBag],
  ["bills?", Receipt],
] as const).map(([words, icon]) => [new RegExp(`\\b(?:${words})\\b`, "i"), icon]);

/** A picture for a purchase, from its category, then whatever else is known about it, such as the shop. Always beside words. */
export function moneyIcon(...names: (string | null | undefined)[]): LucideIcon {
  for (const name of names) {
    const hit = name && ICONS.find(([words]) => words.test(name));
    if (hit) return hit[1];
  }
  return Wallet;
}

export const ACCOUNT_ICONS: Record<AccountType, LucideIcon> = { checking: Landmark, savings: PiggyBank, credit_card: CreditCard, cash: Banknote, investment: TrendingUp, loan: HandCoins, other: Wallet };
