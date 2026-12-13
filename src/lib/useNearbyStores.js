import useLoad from "@/lib/useLoad";
import { api, asList } from "@/lib/api";
import { toStore } from "@/lib/normalize";
import { useShop } from "@/context/ShopContext";

const cache = new Map();
export const cachedStore = (id) => cache.get(String(id)) || null;

export default function useNearbyStores() {
  const { location } = useShop();
  const hasLoc = location?.lat != null;
  const res = useLoad(
    () => api.stores({ lat: location.lat, lng: location.lng }).then((d) => {
      const list = asList(d, "stores").map(toStore);
      list.forEach((s) => cache.set(String(s.id), s));
      return list;
    }),
    [location?.lat, location?.lng], hasLoc, 30000,
  );
  return { ...res, hasLoc };
}
