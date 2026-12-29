import { mode } from './consts';

export interface Environments {
  loginUrl: string;
  cockpitUrl: string;
  cvUrl: string;
  storeUrl: string;
  habitsUrl: string;
  meepleUrl: string;
  yearGoalsUrl: string;
  apiUrl: string;
  /** The Faro receiver the Apps report errors to; empty means no reporting. */
  faroUrl: string;
  mode: string;
}

export const developmentEnvironments: Environments = {
  loginUrl: 'http://localhost:4202',
  cockpitUrl: 'http://localhost:4203',
  cvUrl: 'http://localhost:4204',
  storeUrl: 'http://localhost:4205',
  habitsUrl: 'http://localhost:4208',
  meepleUrl: 'http://localhost:4209',
  yearGoalsUrl: 'http://localhost:4210',
  apiUrl: 'http://localhost:8000',
  faroUrl: '',
  mode: mode.development,
};

export const productionEnvironments: Environments = {
  loginUrl: 'https://login.parda.me',
  cockpitUrl: 'https://cockpit.parda.me',
  cvUrl: 'https://cv.parda.me',
  storeUrl: 'https://store.parda.me',
  habitsUrl: 'https://habits.parda.me',
  meepleUrl: 'https://meeple.parda.me',
  yearGoalsUrl: 'https://year-goals.parda.me',
  apiUrl: 'https://api.parda.me',
  faroUrl: 'https://faro.parda.me/collect',
  mode: mode.production,
};

export function selectEnvironments(isProduction: boolean): Environments {
  return isProduction ? productionEnvironments : developmentEnvironments;
}

export const environments: Environments = selectEnvironments(
  import.meta.env.PROD,
);
