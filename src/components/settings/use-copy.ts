"use client";

import { toast } from "@/lib/api-client";

/** Puts text on the clipboard, and says whether it worked. */
export const useCopy = () => (text: string) => void navigator.clipboard.writeText(text).then(() => toast("Copied"), () => toast("That didn't copy. Select the text instead.", true));
