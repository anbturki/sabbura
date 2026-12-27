import { Andika, Aref_Ruqaa, Red_Hat_Mono, Shadows_Into_Light } from "next/font/google";

const andika = Andika({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-andika" });
const hand = Shadows_Into_Light({ subsets: ["latin"], weight: "400", variable: "--font-hand" });
const ruqaa = Aref_Ruqaa({ subsets: ["arabic"], weight: "400", variable: "--font-ruqaa" });
const mono = Red_Hat_Mono({ subsets: ["latin"], variable: "--font-red-hat-mono" });

export const fontVariables = `${andika.variable} ${hand.variable} ${ruqaa.variable} ${mono.variable}`;
