import { useState, useEffect } from 'react';
import { getOrganizationStorageKey, persistOrganizationValue } from '../utils/organizationStorage';

export type DepartmentKey = 'architectural' | 'structural' | 'boq' | 'inspection' | 'commercial';

export interface DepartmentOfficial {
  id: string;
  role: string;
  name: string;
  title: string;
  regNumber?: string;
  action: string; // What this official did
  department: DepartmentKey;
  status: 'Completed' | 'Verified' | 'Approved & Stamped' | 'Pending';
  date: string;
}

export const DEFAULT_DEPARTMENT_OFFICIALS: Record<DepartmentKey, DepartmentOfficial[]> = {
  architectural: [
    {
      id: 'arch-off-1',
      department: 'architectural',
      role: 'Principal Concept & Space Planning',
      name: 'Lead Project Architect',
      title: 'Lead Project Architect',
      regNumber: 'GIA-ARC-0142',
      action: 'Developed spatial layouts, client brief planning, room dimensions, facade architectural treatments, and municipal building zoning compliance.',
      status: 'Approved & Stamped',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'arch-off-2',
      department: 'architectural',
      role: 'Working Drawings & Architectural Drafter',
      name: 'Senior Architectural Technologist',
      title: 'Senior Architectural Technologist',
      regNumber: 'GIA-TECH-0089',
      action: 'Produced 1:100 architectural layout sheets, exterior front & rear elevations, longitudinal cross-sections X-X & Y-Y, and roof rainwater drainage layouts.',
      status: 'Completed',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'arch-off-3',
      department: 'architectural',
      role: 'Fenestration & Openings Register',
      name: 'Architectural Joinery Specialist',
      title: 'Architectural Joinery Specialist',
      regNumber: 'GIA-DRF-0210',
      action: 'Measured, specified, and scheduled all security doors, glazed sliding aluminum windows, ironmongery profiles, and daylight/ventilation ratios.',
      status: 'Completed',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'arch-off-4',
      department: 'architectural',
      role: 'Technical Review & Building Code Compliance',
      name: 'Senior Compliance Architect',
      title: 'Senior Compliance Architect',
      regNumber: 'GIA-ARC-0098',
      action: 'Audited room clearances, staircase headroom, emergency exits, daylight cross-ventilation, and plot boundary municipal setback lines.',
      status: 'Verified',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'arch-off-5',
      department: 'architectural',
      role: 'Executive Sign-off & Permit Release',
      name: 'Managing Director',
      title: 'Managing Director',
      regNumber: 'GAM-DIR-001',
      action: 'Authorized official design release, corporate seal stamp, client presentation sign-off, and municipal building permit application endorsement.',
      status: 'Approved & Stamped',
      date: new Date().toISOString().split('T')[0],
    },
  ],

  structural: [
    {
      id: 'str-off-1',
      department: 'structural',
      role: 'Structural Analysis & Load Modeling',
      name: 'Lead Structural & Civil Engineer',
      title: 'Lead Structural & Civil Engineer',
      regNumber: 'GAM-COREN-STR-0412',
      action: 'Computed 3D load combinations (BS 8110:1997), column load take-downs, shear forces, bending moments, and foundation pad dimensions for 160 kN/m² soil.',
      status: 'Approved & Stamped',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'str-off-2',
      department: 'structural',
      role: 'Bar Bending (BBS) & Rebar Detailing',
      name: 'Senior Structural Detailer',
      title: 'Senior Structural Detailer',
      regNumber: 'GAM-ENG-DET-0315',
      action: 'Calculated bar cutting lengths, stirrup bends, bending schedules, and total reinforcement weight (16mm, 12mm, 10mm, 8mm high yield B500B steel).',
      status: 'Completed',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'str-off-3',
      department: 'structural',
      role: 'Geotechnical & Foundation Assessment',
      name: 'Geotechnical Specialist',
      title: 'Geotechnical Specialist',
      regNumber: 'GAM-COREN-GEO-0199',
      action: 'Evaluated subsoil strata, coastal ground moisture resistance, foundation concrete cover requirements (50mm pad / 30mm beams), and plinth beams.',
      status: 'Verified',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'str-off-4',
      department: 'structural',
      role: 'Independent Peer Review & Safety Factor Audit',
      name: 'Senior Engineering Consultant',
      title: 'Senior Engineering Consultant',
      regNumber: 'GAM-COREN-STR-0077',
      action: 'Audited deflection limits, crack width controls (w_max ≤ 0.3mm), lap lengths, and lateral wind load resistance (28 m/s basic coastal velocity).',
      status: 'Verified',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'str-off-5',
      department: 'structural',
      role: 'Professional Engineer Seal & Permit Stamp',
      name: 'Lead Structural & Civil Engineer',
      title: 'Lead Structural Engineer',
      regNumber: 'GAM-COREN-STR-0412',
      action: 'Affixed official licensed engineering seal, certified calculations safety factors, and authorized municipal structural permit submission.',
      status: 'Approved & Stamped',
      date: new Date().toISOString().split('T')[0],
    },
  ],

  boq: [
    {
      id: 'boq-off-1',
      department: 'boq',
      role: 'Cost Estimation Head & BOQ Certification',
      name: 'Chief Quantity Surveyor',
      title: 'Chief Quantity Surveyor',
      regNumber: 'GIA-QS-2026-009',
      action: 'Directed project cost controls, audited preliminary overheads, vetted contingency allowances (5%), and certified measured bill pricing.',
      status: 'Approved & Stamped',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'boq-off-2',
      department: 'boq',
      role: 'Quantity Take-Off & Measured Works',
      name: 'Quantity Surveyor (Take-off Lead)',
      title: 'Quantity Surveyor (Take-off Lead)',
      regNumber: 'GIA-QS-0155',
      action: 'Extracted exact physical measurements for Substructure excavation, Reinforced Concrete, Sandcrete blockwork, Roofing trusses, and Finishes.',
      status: 'Completed',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'boq-off-3',
      department: 'boq',
      role: 'Material Pricing & Market Rates Analyst',
      name: 'Cost Estimator & Procurement Analyst',
      title: 'Cost Estimator & Procurement Analyst',
      regNumber: 'GAM-EST-0402',
      action: 'Costed cement bags, basalt aggregates, washed river sand, B500B high-yield rebar, timber profiles, and skilled Gambian masonry daily rates.',
      status: 'Completed',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'boq-off-4',
      department: 'boq',
      role: 'Commercial Risk & Margins Auditor',
      name: 'Commercial Contracts Manager',
      title: 'Commercial Contracts Manager',
      regNumber: 'GIA-QS-0081',
      action: 'Audited contractor margin percentages (10%), tender preliminaries, insurance allocations, and client stage payment cash-flow distributions.',
      status: 'Verified',
      date: new Date().toISOString().split('T')[0],
    },
  ],

  inspection: [
    {
      id: 'ins-off-1',
      department: 'inspection',
      role: 'Lead Field Auditor & Physical Walkthrough',
      name: 'Senior Structural & Site Inspection Engineer',
      title: 'Senior Structural & Site Inspection Engineer',
      regNumber: 'GAM-COREN-CIV-0891',
      action: 'Conducted rigorous on-site audit of foundation excavations, reinforcement cage alignment, rebar spacing, and formwork verticality.',
      status: 'Completed',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'ins-off-2',
      department: 'inspection',
      role: 'Quality Control & Materials Inspector',
      name: 'Materials Testing & Quality Inspector',
      title: 'Materials Testing & Quality Inspector',
      regNumber: 'GAM-QC-0234',
      action: 'Inspected 50mm spacer cover blocks, checked rebar rust/cleanliness, verified blockwork mortar bed thickness, and monitored concrete batch slump.',
      status: 'Verified',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'ins-off-3',
      department: 'inspection',
      role: 'Health, Safety & Municipal Setbacks Officer',
      name: 'HSE & Compliance Specialist',
      title: 'HSE & Compliance Specialist',
      regNumber: 'NEBOSH-GAM-0518',
      action: 'Audited mandatory worker PPE, excavation trench safety, perimeter boundary setback dimensions, and environmental waste containment.',
      status: 'Verified',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'ins-off-4',
      department: 'inspection',
      role: 'Director of Field Engineering / Final Signatory',
      name: 'Lead Structural & Civil Engineer',
      title: 'Director of Engineering & Technical Signatory',
      regNumber: 'GAM-COREN-STR-0412',
      action: 'Reviewed overall inspection score, checked resolution of punch list items, stamped the official certificate, and approved concrete pour clearance.',
      status: 'Approved & Stamped',
      date: new Date().toISOString().split('T')[0],
    },
  ],

  commercial: [
    {
      id: 'com-off-1',
      department: 'commercial',
      role: 'Commercial Billing & Invoicing Specialist',
      name: 'Finance & Contracts Officer',
      title: 'Finance & Contracts Officer',
      regNumber: 'GAM-ACC-0388',
      action: 'Formulated commercial invoices, milestone breakdown schedules, Gambian Dalasi currency accounting, and official banking remittance references.',
      status: 'Completed',
      date: new Date().toISOString().split('T')[0],
    },
    {
      id: 'com-off-2',
      department: 'commercial',
      role: 'Executive Director & Corporate Signatory',
      name: 'Managing Director',
      title: 'Managing Director',
      regNumber: 'GAM-DIR-001',
      action: 'Authorized contractual terms, issued contractor warranty commitments, and executed official corporate signature on client agreements.',
      status: 'Approved & Stamped',
      date: new Date().toISOString().split('T')[0],
    },
  ],
};

const STORAGE_KEY = () => getOrganizationStorageKey('univision_department_officials_v1');

export function getStoredOfficials(): Record<DepartmentKey, DepartmentOfficial[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          architectural: parsed.architectural || DEFAULT_DEPARTMENT_OFFICIALS.architectural,
          structural: parsed.structural || DEFAULT_DEPARTMENT_OFFICIALS.structural,
          boq: parsed.boq || DEFAULT_DEPARTMENT_OFFICIALS.boq,
          inspection: parsed.inspection || DEFAULT_DEPARTMENT_OFFICIALS.inspection,
          commercial: parsed.commercial || DEFAULT_DEPARTMENT_OFFICIALS.commercial,
        };
      }
    }
  } catch {}
  return DEFAULT_DEPARTMENT_OFFICIALS;
}

export function saveStoredOfficials(officials: Record<DepartmentKey, DepartmentOfficial[]>): boolean {
  try {
    const storageKey = STORAGE_KEY();
    const serialized = JSON.stringify(officials);
    if (localStorage.getItem(storageKey) !== serialized) {
      localStorage.setItem(storageKey, serialized);
      persistOrganizationValue(storageKey, serialized);
      window.dispatchEvent(new Event('univision_officials_updated'));
    }
    return true;
  } catch (e) {
    console.warn('Failed to save officials to storage', e);
    return false;
  }
}

export function useDepartmentOfficials(department?: DepartmentKey) {
  const [allOfficials, setAllOfficials] = useState<Record<DepartmentKey, DepartmentOfficial[]>>(getStoredOfficials);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'error'>('saved');

  useEffect(() => {
    const storageKey = STORAGE_KEY();
    setSaveStatus(saveStoredOfficials(allOfficials) ? 'saved' : 'error');
  }, [allOfficials]);

  useEffect(() => {
    const storageKey = STORAGE_KEY();
    const handleUpdate = () => {
      setAllOfficials(getStoredOfficials());
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea === localStorage && event.key === storageKey) {
        setAllOfficials(getStoredOfficials());
      }
    };
    window.addEventListener('univision_officials_updated', handleUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('univision_officials_updated', handleUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updateOfficial = (
    dept: DepartmentKey,
    id: string,
    updates: Partial<DepartmentOfficial>
  ) => {
    setAllOfficials((prev) => ({
      ...prev,
      [dept]: (prev[dept] || []).map((off) => (off.id === id ? { ...off, ...updates } : off)),
    }));
  };

  const addOfficial = (dept: DepartmentKey, newOfficial: Omit<DepartmentOfficial, 'id' | 'department'>) => {
    const created: DepartmentOfficial = {
      ...newOfficial,
      id: `${dept}-off-${Date.now()}`,
      department: dept,
    };
    setAllOfficials((prev) => ({
      ...prev,
      [dept]: [...(prev[dept] || []), created],
    }));
  };

  const deleteOfficial = (dept: DepartmentKey, id: string) => {
    setAllOfficials((prev) => ({
      ...prev,
      [dept]: (prev[dept] || []).filter((off) => off.id !== id),
    }));
  };

  const resetToDefaults = (dept?: DepartmentKey) => {
    if (dept) {
      setAllOfficials((prev) => ({
        ...prev,
        [dept]: [...DEFAULT_DEPARTMENT_OFFICIALS[dept]],
      }));
    } else {
      setAllOfficials({
        architectural: [...DEFAULT_DEPARTMENT_OFFICIALS.architectural],
        structural: [...DEFAULT_DEPARTMENT_OFFICIALS.structural],
        boq: [...DEFAULT_DEPARTMENT_OFFICIALS.boq],
        inspection: [...DEFAULT_DEPARTMENT_OFFICIALS.inspection],
        commercial: [...DEFAULT_DEPARTMENT_OFFICIALS.commercial],
      });
    }
  };

  return {
    allOfficials,
    officials: department ? allOfficials[department] || [] : [],
    updateOfficial,
    addOfficial,
    deleteOfficial,
    resetToDefaults,
    saveStatus,
  };
}
