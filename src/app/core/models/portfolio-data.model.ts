import { Achievement } from './achievement.model';

export interface PortfolioProfile {
  network: string;
  username: string;
  url: string;
}

export interface PortfolioLocation {
  city: string;
  country: string;
}

export interface PortfolioBasics {
  name: string;
  title: string;
  role: string;
  phone: string;
  email: string;
  location: PortfolioLocation;
  profiles: PortfolioProfile[];
  summary: string;
}

export interface PortfolioWorkProject {
  name: string;
  description: string;
  environment?: string;
  startDate?: string;
  endDate?: string;
  highlights: string[];
  technologies: string[];
}

export interface PortfolioProject {
  id: string;
  title: string;
  thumbnailUrl?: string;
  summary?: string;
  description?: string;
  category?: 'web' | 'mobile' | 'api' | 'platform';
  technologies?: string[];
  featured?: boolean;
  liveUrl?: string;
  sourceUrl?: string;
}

export interface PortfolioWork {
  company: string;
  position: string;
  location: string;
  startDate: string;
  endDate: string;
  projects: PortfolioWorkProject[];
}

export interface PortfolioLanguage {
  language: string;
  fluency: string;
}

export interface PortfolioData {
  basics: PortfolioBasics;
  work: PortfolioWork[];
  projects?: PortfolioProject[];
  achievements?: Achievement[];
  languages: PortfolioLanguage[];
}
