import type { Metadata } from "next";
import Shengji from "@/components/shengji/Shengji";

export const metadata: Metadata = {
  title: "Shengji · Card Games",
};

export default function ShengjiPage() {
  return <Shengji />;
}
