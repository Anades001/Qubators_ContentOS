"use client";

import { useEffect, useState } from "react";
import { api } from "./api-client";
import type { Brand, BrandDna } from "./types";

/** Loads the brand + current DNA for headers and prompts on brand sub-pages. */
export function useBrand(id: string) {
  const [brand, setBrand] = useState<Brand | null>(null);
  const [dna, setDna] = useState<BrandDna | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ brand: Brand; dna: BrandDna | null }>(`/api/brands/${id}`)
      .then((r) => {
        setBrand(r.brand);
        setDna(r.dna);
      })
      .catch((err: Error) => setError(err.message));
  }, [id]);
  return { brand, dna, error };
}
