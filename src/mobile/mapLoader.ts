// Share the same chunk promise between the map tab and photo location editors.
let pending: Promise<typeof import('./TravelMap')> | undefined;
export const loadTravelMap = () => pending ??= import('./TravelMap').catch(error => {
  pending = undefined;
  throw error;
});
export const preloadTravelMap = () => { void loadTravelMap().catch(() => {}); };
