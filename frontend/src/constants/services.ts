export interface ServicePreset {
  name: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export const SERVICE_PRESETS: ServicePreset[] = [
  {
    name: 'Corte',
    bgClass: 'bg-[#F3ECFA]',
    textClass: 'text-[#5B3272]',
    borderClass: 'border-[#DFD2F2]',
  },
  {
    name: 'Tinte / Color',
    bgClass: 'bg-[#F7ECF6]',
    textClass: 'text-[#73326A]',
    borderClass: 'border-[#E8CEE5]',
  },
  {
    name: 'Cepillado',
    bgClass: 'bg-[#EEF1FA]',
    textClass: 'text-[#3F4A7D]',
    borderClass: 'border-[#D5DCF2]',
  },
  {
    name: 'Peinado',
    bgClass: 'bg-[#FBF0F5]',
    textClass: 'text-[#823B5B]',
    borderClass: 'border-[#EED2DF]',
  },
  {
    name: 'Keratina / Tratamiento',
    bgClass: 'bg-[#EBF6F2]',
    textClass: 'text-[#28634E]',
    borderClass: 'border-[#CBE7DC]',
  },
  {
    name: 'Manicure',
    bgClass: 'bg-[#FDF1F0]',
    textClass: 'text-[#8C453E]',
    borderClass: 'border-[#F3D5D2]',
  },
  {
    name: 'Pedicure',
    bgClass: 'bg-[#F5F0FA]',
    textClass: 'text-[#5D467C]',
    borderClass: 'border-[#DFD3F0]',
  },
  {
    name: 'Cejas / Pestañas',
    bgClass: 'bg-[#FAF3EA]',
    textClass: 'text-[#7A5328]',
    borderClass: 'border-[#EDE0CE]',
  },
  {
    name: 'Otro',
    bgClass: 'bg-[#F3F1F6]',
    textClass: 'text-[#554B61]',
    borderClass: 'border-[#E0DBE6]',
  },
];

const STYLE_BY_NAME = new Map(SERVICE_PRESETS.map((s) => [s.name.toLowerCase(), s]));

/** Returns gentle pastel badge classes for any service label. */
export function getServiceStyle(serviceName: string): ServicePreset {
  const exact = STYLE_BY_NAME.get(serviceName.trim().toLowerCase());
  if (exact) return exact;
  return {
    name: serviceName,
    bgClass: 'bg-[#F2EBFA]',
    textClass: 'text-[#5B3272]',
    borderClass: 'border-[#DFD2F2]',
  };
}

export const QUICK_TIME_SLOTS: { value: string; label: string }[] = [
  { value: '08:00', label: '8:00 AM' },
  { value: '09:00', label: '9:00 AM' },
  { value: '10:00', label: '10:00 AM' },
  { value: '11:00', label: '11:00 AM' },
  { value: '12:00', label: '12:00 PM' },
  { value: '14:00', label: '2:00 PM' },
  { value: '15:00', label: '3:00 PM' },
  { value: '16:00', label: '4:00 PM' },
  { value: '17:00', label: '5:00 PM' },
  { value: '18:00', label: '6:00 PM' },
];
