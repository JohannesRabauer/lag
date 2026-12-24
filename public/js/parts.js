// Little drawings of the parts a probe can be fitted with.
const draw = (body) => `<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="#2b1b33" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
export const PART_ART = {
  magnet: draw('<path d="M9 8h10v17a5 5 0 0 0 10 0V8h10v17a15 15 0 0 1-30 0z" fill="#c8324f"/><path d="M9 8h10v8H9zM29 8h10v8H29z" fill="#fff6e0"/>'),
  anchor: draw('<circle cx="24" cy="9" r="4.500" fill="#fff6e0"/><path d="M21 14h6v21q7-1 9-8l-4 1 6-8 5 9-4-1q-4 15-15 15T9 28l-4 1 5-9 6 8-4-1q2 7 9 8z" fill="#1f6f96"/>'),
  bumper: draw('<circle cx="24" cy="24" r="18" fill="#f5c13d"/><circle cx="24" cy="24" r="10" fill="#fff6e0"/><path d="M24 6v8M24 34v8M6 24h8M34 24h8"/>'),
  drill: draw('<path d="M6 17h13v14H6z" fill="#c8324f"/><path d="M19 12l24 12-24 12z" fill="#fff6e0"/><path d="M26 16l-3 18M34 20l-2 9"/>'),
  relay: draw('<path d="M24 11l11 6.500v13L24 37l-11-6.500v-13z" fill="#5f9c86"/><circle cx="24" cy="24" r="4" fill="#fff6e0"/><path d="M6 15q-4 9 0 18M42 15q4 9 0 18"/>'),
  tailwind: draw('<path d="M18 14h20l6 10-6 10H18z" fill="#8fa9b3"/><path d="M18 15L4 24l14 9-3-9z" fill="#f07a3c"/>'),
  thrill: draw('<circle cx="24" cy="24" r="18" fill="#fff6e0"/><path d="M12 20h10M26 20h10M12 20q1 6 5 6t5-6M26 20q1 6 5 6t5-6" fill="#2b1b33"/><path d="M17 34q8 4 14-2"/>'),
  spare: draw('<path d="M12 24L4 16v16z" fill="#fff6e0"/><path d="M44 24Q32 11 11 16v16q21 5 33-8z" fill="#c8324f"/><circle cx="28" cy="24" r="4.500" fill="#fff6e0"/>'),
};
