import { useSyncExternalStore } from "react";
import { januaryPreviewHost } from "@/lib/january-host";
const subscribe = () => () => {};
import logo from "@/assets/cafe1-logo.webp";
import court from "@/assets/cafe1-hero.webp";

export function Renovation() {
  const preview = useSyncExternalStore(
    subscribe,
    () => januaryPreviewHost(window.location.hostname),
    () => false,
  );
  return (
    <main className="grid min-h-svh bg-[#fbf6ed] text-[#271a16] md:grid-cols-2">
      <div className="mx-auto flex w-full max-w-xl flex-col justify-center px-6 py-10 sm:px-12 lg:py-20">
        <img
          src={logo}
          alt="Café 1"
          className="mb-10 h-20 w-28 object-contain object-left sm:mb-16 sm:h-24"
        />
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#a5261c]">
          St Albans Crown Court
        </p>
        <h1 className="mt-5 font-display text-5xl font-bold leading-[1.04] tracking-tight lg:text-7xl">
          Our site is under renovation.
        </h1>
        <div className="mt-9 border-t border-[#271a16]/20 pt-6">
          {preview && (
            <a
              href="/january"
              className="mt-6 inline-flex rounded-full bg-[#a5261c] px-6 py-3 font-semibold text-white"
            >
              Preview Café 1 website →
            </a>
          )}
        </div>
      </div>
      <div className="relative min-h-64">
        <img
          src={court}
          alt="A selection of Café 1 lunches"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>
    </main>
  );
}
