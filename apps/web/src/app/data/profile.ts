/** Public profile facts — fallback when API is unavailable; CMS source of truth is Postgres. */
export interface ProfileExperience {
  title: string;
  org: string;
  period: string;
  location: string;
  bullets: string[];
}

export interface ProfileEducation {
  school: string;
  credential: string;
  period: string;
  detail: string;
}

export interface ProfileLocaleOverlay {
  headline?: string;
  jobTitle?: string;
  location?: string;
  company?: string;
  about?: string[];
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
  experience: ProfileExperience[];
  education: ProfileEducation[];
  certifications: string[];
  /** Optional locale overlays from CMS (`i18n.th`, …). */
  i18n?: { th?: ProfileLocaleOverlay; en?: ProfileLocaleOverlay };
}

/** Apply locale overlay fields when present (experience/education stay SoT language). */
export function localizeProfile(profile: Profile, locale: 'en' | 'th'): Profile {
  if (locale !== 'th') {
    return profile;
  }
  const th = profile.i18n?.th;
  if (!th) {
    return profile;
  }
  return {
    ...profile,
    headline: th.headline || profile.headline,
    jobTitle: th.jobTitle || profile.jobTitle,
    location: th.location || profile.location,
    company: th.company || profile.company,
    about: th.about?.length ? th.about : profile.about,
  };
}

export const PROFILE_FALLBACK: Profile = {
  name: 'Chanachai Otepim',
  headline:
    'R&D Lead Developer | Full-Stack (Angular, FastAPI, Spring Boot) | AI Integration',
  jobTitle: 'Front-End R&D Lead & Full-Stack Engineer',
  location: 'Nonthaburi, Thailand',
  email: 'chanachai.pmg.eng@gmail.com',
  linkedIn: 'https://www.linkedin.com/in/chanachai-otepim-715890373',
  github: 'https://github.com/chanachaipmgeng',
  company: 'myHR Corporation Limited',
  avatarUrl: '',
  resumeUrl: '/resume.html',
  availability: '',
  yearsExperience: 8,
  about: [
    'Seasoned software developer with 8+ years in tech, currently Front-End R&D Lead at myHR Thailand.',
    'Full-stack focus on Angular, Python FastAPI, and Java Spring Boot; CI/CD with Jenkins (including automated pipeline cloning), Docker, pgvector, and GitHub.',
    'Hands-on AI/ML for computer vision and facial recognition — InsightFace, YOLOv8, and face-api.js in enterprise platforms.',
    'Leads mentorship: technical assessments, standard Git workflows, and CI/CD training to raise engineering quality.',
  ],
  experience: [
    {
      title: 'Front-End Developer Manager',
      org: 'myHR Corporation Limited',
      period: 'May 2024 – Present',
      location: 'Nonthaburi, Thailand',
      bullets: [
        'Analyze and design solutions for customer satisfaction.',
        'Design systems, UX/UI, databases, and web prototypes from requirements.',
        'Develop web applications and lead Front-End R&D direction.',
      ],
    },
    {
      title: 'Senior Web Development Specialist',
      org: 'myHR Corporation Limited',
      period: 'Sep 2018 – May 2024',
      location: 'Nonthaburi, Thailand',
      bullets: [
        'Built TypeScript / Angular products; researched standards and resolved production issues.',
        'Owned design-to-delivery, R&D for new products, and project coaching for the team.',
      ],
    },
    {
      title: 'Software Engineer',
      org: 'Freewill Solutions Company Limited',
      period: 'Sep 2017 – Aug 2018',
      location: 'Khon Kaen, Thailand',
      bullets: ['Software engineering delivery across web application workstreams.'],
    },
  ],
  education: [
    {
      school: 'Dhurakij Pundit University (DPU)',
      credential: 'Bachelor’s — Information Technology and Data Science',
      period: '2023 – 2025',
      detail:
        'GPA 3.97 · Python, Big Data, AI/ML, analytics. Capstone: multi-tenant face recognition web app (Angular + FastAPI).',
    },
    {
      school: 'Rajamangala University of Technology Isan',
      credential: 'Vocational Certificate — Computer Technology',
      period: '',
      detail: 'GPA 2.98',
    },
  ],
  certifications: [
    'AI for All: From Basics to GenAI Practice — NVIDIA (Sep 2023)',
    'Introduction to Programming with Python — Samsung Innovation Campus Thailand (Jun 2023)',
    'Information Technology Passport Examination (IP) — THIP23A0023 (Dec 2023)',
    'Gemini Certified Educator — Google for Education (Sep 2023 – Sep 2028)',
  ],
  i18n: {
    th: {
      headline: 'R&D Lead Developer | ฟูลสแต็ก (Angular, FastAPI, Spring Boot) | ผสาน AI',
      jobTitle: 'Front-End R&D Lead และวิศวกรฟูลสแต็ก',
      location: 'นนทบุรี ประเทศไทย',
      about: [
        'นักพัฒนาซอฟต์แวร์มากประสบการณ์กว่า 8 ปี ปัจจุบันเป็น Front-End R&D Lead ที่ myHR ประเทศไทย',
        'โฟกัสฟูลสแต็ก Angular, Python FastAPI และ Java Spring Boot รวม CI/CD ด้วย Jenkins, Docker, pgvector และ GitHub',
        'ลงมือ AI/ML สำหรับคอมพิวเตอร์วิชันและการรู้จำใบหน้า — InsightFace, YOLOv8 และ face-api.js ในแพลตฟอร์มองค์กร',
        'นำเมนเทอร์: ประเมินทางเทคนิค มาตรฐาน Git และฝึก CI/CD เพื่อยกระดับคุณภาพวิศวกรรม',
      ],
    },
  },
};

/** @deprecated use PROFILE_FALLBACK — kept for import compatibility during migration */
export const PROFILE = PROFILE_FALLBACK;
