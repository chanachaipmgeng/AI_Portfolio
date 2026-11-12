/** Public profile facts — fallback when API is unavailable; CMS source of truth is Postgres. */
export interface ProfileExperience {
  title: string;
  org: string;
  period: string;
  location: string;
  bullets: string[];
  /** Optional employer mark. Lives in the profile JSON payload — no schema change. */
  logoUrl?: string;
}

export interface ProfileEducation {
  school: string;
  credential: string;
  period: string;
  detail: string;
  /** Optional public proof URL (PDF/image). Prefer redacted docs for transcripts. */
  evidenceUrl?: string;
}

export interface ProfileLanguage {
  name: string;
  level: string;
}

export interface ProfileCertification {
  title: string;
  /** Optional public proof URL (PDF/image under /assets or /media). */
  evidenceUrl?: string;
}

export interface ProfileLocaleOverlay {
  /** Locale-specific display name (e.g. Thai legal name ชนะชัย โอดพิมพ์). */
  name?: string;
  headline?: string;
  jobTitle?: string;
  location?: string;
  company?: string;
  about?: string[];
  availability?: string;
  /** Locale-specific language names and levels. Empty falls back to base `languages`. */
  languages?: ProfileLanguage[];
  /** Locale-specific experience translations. */
  experience?: ProfileExperience[];
}

export interface Profile {
  name: string;
  headline: string;
  jobTitle: string;
  location: string;
  email: string;
  linkedIn: string;
  github: string;
  company: string;
  /** Headshot URL from Admin → Media; empty renders a monogram instead. */
  avatarUrl?: string;
  resumeUrl?: string;
  availability?: string;
  yearsExperience?: number | null;
  about: string[];
  /** Spoken / written languages for public profile + GraphRAG grounding. */
  languages?: ProfileLanguage[];
  experience: ProfileExperience[];
  education: ProfileEducation[];
  certifications: ProfileCertification[];
  /** Optional locale overlays from CMS (`i18n.th`, …). */
  i18n?: { th?: ProfileLocaleOverlay; en?: ProfileLocaleOverlay };
}

/** Normalize legacy string[] certifications from older API payloads. */
export function normalizeCertifications(
  input: Array<string | ProfileCertification> | undefined | null,
): ProfileCertification[] {
  if (!input?.length) {
    return [];
  }
  const out: ProfileCertification[] = [];
  for (const item of input) {
    if (typeof item === 'string') {
      const title = item.trim();
      if (title) {
        out.push({ title, evidenceUrl: '' });
      }
      continue;
    }
    const title = (item.title || '').trim();
    if (!title) {
      continue;
    }
    out.push({ title, evidenceUrl: (item.evidenceUrl || '').trim() });
  }
  return out;
}

/** Apply locale overlay fields when present (experience/education stay SoT language). */
export function localizeProfile(profile: Profile, locale: 'en' | 'th'): Profile {
  const normalized: Profile = {
    ...profile,
    certifications: normalizeCertifications(profile.certifications as Array<string | ProfileCertification>),
  };
  if (locale !== 'th') {
    return normalized;
  }
  const th = normalized.i18n?.th;
  if (!th) {
    return normalized;
  }
  return {
    ...normalized,
    name: th.name || normalized.name,
    headline: th.headline || normalized.headline,
    jobTitle: th.jobTitle || normalized.jobTitle,
    location: th.location || normalized.location,
    company: th.company || normalized.company,
    about: th.about?.length ? th.about : normalized.about,
    availability: th.availability || normalized.availability,
    languages: th.languages?.length ? th.languages : normalized.languages,
    experience: th.experience?.length ? th.experience : normalized.experience,
  };
}

export const PROFILE_FALLBACK: Profile = {
  name: 'Chanachai Otepim',
  headline:
    'R&D Lead Developer | Full-Stack (Angular, FastAPI, Spring Boot) | AI Integration',
  jobTitle: 'Front-End Developer Manager (R&D) & Full-Stack Engineer',
  location: 'Nonthaburi, Thailand',
  email: 'chanachai.pmg.eng@gmail.com',
  linkedIn: 'https://www.linkedin.com/in/chanachai-otepim-715890373',
  github: 'https://github.com/chanachaipmgeng',
  company: 'myHR Corporation Limited',
  avatarUrl: '/assets/avatar-chanachai.jpg',
  resumeUrl: '/resume.html',
  availability: 'Open to full-time and freelance · Bangkok metropolitan area',
  yearsExperience: 8,
  about: [
    'Programmer with eight years of experience leading and developing product teams — delivering scalable systems for large enterprises and improving application performance.',
    'Currently Front-End Developer Manager (R&D) at myHR Thailand; full-stack focus on Angular, Python FastAPI, and Java Spring Boot with CI/CD (Jenkins), Docker, and GitHub.',
    'Hands-on AI/ML for computer vision and facial recognition — InsightFace, YOLOv8, and face-api.js in enterprise platforms.',
    'Strong in system analysis, UX/UI prototyping, and mentoring: technical guidance, Git standards, and raising Front-End engineering quality.',
  ],
  languages: [
    {
      name: 'Thai',
      level: 'Native — excellent speak / read / write',
    },
    {
      name: 'English',
      level: 'Working proficiency — fair speak; good read / write',
    },
  ],
  experience: [
    {
      title: 'Front-End Developer Manager (R&D)',
      org: 'myHR Corporation Limited',
      period: 'May 2024 – Present',
      location: 'Nonthaburi, Thailand',
      logoUrl: '/assets/employers/myhr.svg',
      bullets: [
        'Oversee Front-End R&D: analyze requirements, design systems/UX/UI prototypes, and ship web applications for enterprise customers.',
        'Research and incubate new products while hardening existing platforms for performance and reliability.',
        'Delivered Planetarium eTicket (Angular + FastAPI + SQL Server) with seat-hold, QR payment, and admin recover flows.',
        'Built IVAP multi-tenant video analytics (Angular zoneless + FastAPI + GPU workers) with YOLO/InsightFace pipelines and ops SLOs.',
        'Built ai-core-service, a shared AI backend (LLM, speech, face, YOLO, model registry) behind a metered per-project BFF, and moved SentinelVision, IVAP, myTask, and this portfolio onto it.',
        'Led DGF/YNEX enterprise Angular frontend across 7 business modules with JWT RBAC and four backend microservice APIs.',
        'Coach the team: assign work, unblock delivery, and raise Front-End engineering quality.',
        'Led mySkill-X (synto) HRD Angular 21 Nx SPA — zoneless/signals, Syncfusion, six HRD feature libs, and GitLab CI with Playwright/Vitest gates.',
        'Supported a third-round gray-box penetration test of the Khon Kaen University HR web application (August 2026), with remediation checked on revisit under OWASP web-application testing.',
        'Trained the programmer team and led the myHRPLUS v4 migration from Angular 14 to 22 across the ESS SPA, Spring API, and JBoss backoffice, with GitLab merge-request gates.',
        'Built SentinelVision walk-up face attendance and access (Angular + FastAPI + InsightFace/pgvector), with a measured rush-hour ceiling of 24 kiosks on one two-GPU host.',
      ],
    },
    {
      title: 'Senior Web Development Specialist (R&D)',
      org: 'myHR Corporation Limited',
      period: 'Sep 2018 – May 2024',
      location: 'Nonthaburi, Thailand',
      logoUrl: '/assets/employers/myhr.svg',
      bullets: [
        'Analyzed and designed systems (HTML/CSS/Java/JavaScript/TypeScript/Angular); researched standards and resolved production issues.',
        'Designed UX/UI and executive prototypes; advised teammates and stakeholders on delivery techniques.',
        'Transformed myHR into myHR+ and owned Front-End delivery across HR product modules.',
        'Designed and built Talent Management and Shift Planning modules on the myHR platform.',
        'Designed, developed, and maintained Myjob (personnel recruitment) for myHR.',
        'Managed Zeeme / Zeeserver time-attendance and SHR human-resource systems; developed Zeesecurity.',
        'Collaborated on the e-procurement system for CP-ALL.',
        'Designed and built the annual evaluation Front-End for ThaiPBS (2021–2022).',
        'Designed and built the E-learning Front-End for Rajamangala University of Technology Thanyaburi (2023).',
      ],
    },
    {
      title: 'Software Engineer (Research & Development)',
      org: 'Freewill Solutions Company Limited',
      period: 'Sep 2017 – Aug 2018',
      location: 'Khon Kaen, Thailand',
      logoUrl: '/assets/employers/freewill.svg',
      bullets: [
        'Gathered requirements and designed UX for web applications.',
        'Implemented and improved systems in Java; researched technologies to raise delivery quality.',
        'Diagnosed root causes of production defects and shipped durable fixes.',
      ],
    },
    {
      title: 'Software Engineer Intern (Research & Development)',
      org: 'Freewill Solutions Company Limited',
      period: 'Sep 2016 – Dec 2016',
      location: 'Khon Kaen, Thailand',
      logoUrl: '/assets/employers/freewill.svg',
      bullets: ['Built an online inventory / stock web system as part of R&D delivery.'],
    },
  ],
  education: [
    {
      school: 'Dhurakij Pundit University (DPU)',
      credential: 'Bachelor of Science — Information Technology and Data Science',
      period: 'Aug 2023 – Aug 2025',
      detail:
        'GPAX 3.97 · 132 credits · Graduated 8 Aug 2025 · College of Innovative Technology and Engineering. Capstone / project stream in IT & data (Angular + FastAPI face-recognition work).',
      evidenceUrl: '',
    },
    {
      school: 'Rajamangala University of Technology Isan (Khon Kaen Campus)',
      credential: 'Diploma of Computer Technology (ปวส.)',
      period: 'Jun 2011 – Mar 2014',
      detail: 'GPA 2.98 · Faculty of Technical Education · Transcript closed 1 Apr 2014.',
      evidenceUrl: '',
    },
  ],
  certifications: [
    {
      title: 'OIC InsurTech Award 2025 — Top 80 Finalist (team myTrustInsurTech)',
      evidenceUrl: '/assets/credentials/oic-insurtech-award-2025-finalist.jpg',
    },
    {
      title: 'Gemini Certified Educator — Google for Education (15 Sep 2025 – 14 Sep 2028)',
      evidenceUrl: '/assets/credentials/gemini-certified-educator-2025-09.pdf',
    },
    {
      title: 'AI for All: From Basics to GenAI Practice — NVIDIA (Sep 2025)',
      evidenceUrl: '/assets/credentials/nvidia-ai-for-all-2025-09.pdf',
    },
    {
      title: 'Introduction to Artificial Intelligence in the Workplace — Samsung Innovation Campus (19 Dec 2024)',
      evidenceUrl: '/assets/credentials/samsung-ai-workplace-2024-12.jpg',
    },
    {
      title: 'Introduction to Programming with Python — Samsung Innovation Campus (16 Dec 2024)',
      evidenceUrl: '/assets/credentials/samsung-python-2024-12.jpg',
    },
    {
      title:
        'Information Technology Professionals Examination (ITPE / IP) — THIP23A0023 (22 Oct 2023 / Future Academy of Thailand & IPA Japan)',
      evidenceUrl: '/assets/credentials/itpe-ip-thip23a0023.pdf',
    },
    {
      title:
        'Implementing ISO/IEC 27001:2013 Information Security Management Systems — BSI Group Thailand (Sep 2020)',
      evidenceUrl: '',
    },
    {
      title: 'ACM-ICPC Thailand Programming Contest — regional (2015–2016)',
      evidenceUrl: '',
    },
    {
      title: 'National Inventor’s Day exhibit — National Research Council of Thailand (Feb 2016)',
      evidenceUrl: '',
    },
  ],
  i18n: {
    th: {
      name: 'ชนะชัย โอดพิมพ์',
      headline: 'R&D Lead Developer | ฟูลสแต็ก (Angular, FastAPI, Spring Boot) | ผสาน AI',
      jobTitle: 'Front-End Developer Manager (R&D) และวิศวกรฟูลสแต็ก',
      location: 'นนทบุรี ประเทศไทย',
      about: [
        'โปรแกรมเมอร์ประสบการณ์กว่า 8 ปี นำทีมพัฒนาและยกระดับประสิทธิภาพระบบ IT สำหรับองค์กรขนาดใหญ่',
        'ปัจจุบันเป็น Front-End Developer Manager (R&D) ที่ myHR ประเทศไทย — โฟกัส Angular, Python FastAPI และ Java Spring Boot รวม CI/CD ด้วย Jenkins, Docker และ GitHub',
        'ลงมือ AI/ML สำหรับคอมพิวเตอร์วิชันและการรู้จำใบหน้า — InsightFace, YOLOv8 และ face-api.js ในแพลตฟอร์มองค์กร',
        'เข้มแข็งด้านการวิเคราะห์ระบบ ออกแบบ UX/UI และเมนเทอร์ทีมเพื่อยกระดับคุณภาพ Front-End',
      ],
      availability: 'สนใจงานประจำและฟรีแลนซ์ · กรุงเทพปริมณฑล',
      languages: [
        { name: 'ไทย', level: 'ภาษาแม่ — พูด/อ่าน/เขียนดีเยี่ยม' },
        { name: 'อังกฤษ', level: 'ใช้ทำงานได้ — พูดพอใช้ อ่าน/เขียนดี' },
      ],
    },
  },
};
