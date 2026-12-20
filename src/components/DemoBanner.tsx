import { isSupabaseConfigured } from "@/lib/supabase";

// Bandeau visible sur tout le site tant qu'il n'est relié à aucune base de données
export function DemoBanner() {
  if (isSupabaseConfigured()) return null;
  return (
    <div className="bg-accent-500 text-night text-center text-sm font-semibold px-4 py-2">
      Site de démonstration — trajets, places et paiements sont des exemples. N&apos;envoyez pas d&apos;argent.
    </div>
  );
}
