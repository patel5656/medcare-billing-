export const CLINIC_LOCATIONS = {
  houston: {
    id: 'houston',
    label: 'Houston Location',
    address: '9900 Westpark Drive, 354 Houston, TX 77063',
    phone: '346-338-7020',
  },
  dallas: {
    id: 'dallas',
    label: 'Dallas Location',
    address: '9550 Forest Lane, Suite 464, Dallas, TX 75243',
    phone: '346-338-7020',
  },
};

export const resolveClinicAddress = (data) => {
  const raw =
    data?.treatmentLocation ||
    data?.clinicLocation ||
    data?.clinicAddress ||
    data?.location ||
    data?.patient?.treatmentLocation ||
    data?.patient?.clinicLocation ||
    data?.patient?.clinicAddress ||
    data?.patient?.location ||
    '';
  const lower = String(raw).toLowerCase();
  if (lower.includes('dallas') || lower.includes('9550') || lower.includes('forest')) {
    return CLINIC_LOCATIONS.dallas.address;
  }
  return CLINIC_LOCATIONS.houston.address;
};
