// src/adresses/adresseBanService.ts

export interface AdresseSuggestion {
  id: string;
  label: string; // libellé complet
  lat: number;
  lon: number;
}

const BAN_ENDPOINT = "https://api-adresse.data.gouv.fr/search/";

/**
 * Appelle l'API Adresse.data.gouv.fr pour rechercher des adresses.
 *
 * @param query Texte saisi par l'utilisateur
 * @param limit Nombre maximum de résultats (par défaut 5)
 */
export async function searchAdresseBan(
  query: string,
  limit: number = 5
): Promise<AdresseSuggestion[]> {
  const trimmed = query.trim();

  if (!trimmed) {
    return [];
  }

  const url = `${BAN_ENDPOINT}?q=${encodeURIComponent(
    trimmed
  )}&limit=${limit}&autocomplete=1`;

  const response = await fetch(url);

  if (!response.ok) {
    console.error("Erreur API BAN", response.status, response.statusText);
    throw new Error("Erreur lors de l'appel à l'API d'adresses.");
  }

  const json = await response.json();

  const features = Array.isArray(json.features) ? json.features : [];

  return features.map((f: any) => {
    const props = f.properties ?? {};
    const geom = f.geometry ?? {};
    const coords = Array.isArray(geom.coordinates) ? geom.coordinates : [0, 0];

    return {
      id: props.id ?? props.hash ?? props.label ?? Math.random().toString(),
      label: props.label ?? "",
      // BAN renvoie [lon, lat]
      lon: typeof coords[0] === "number" ? coords[0] : 0,
      lat: typeof coords[1] === "number" ? coords[1] : 0,
    } as AdresseSuggestion;
  });
}
