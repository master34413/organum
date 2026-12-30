// Independent build switches. Neither affects storage, imports or source details.
export const collectorEnabled = import.meta.env?.VITE_ORGANUM_COLLECTOR !== 'off';
export const unifiedDock = collectorEnabled && import.meta.env?.VITE_ORGANUM_UNIFIED_DOCK !== 'off';
export const graphEnabled = import.meta.env?.VITE_ORGANUM_GRAPH === 'on';
