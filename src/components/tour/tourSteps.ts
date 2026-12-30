import type { UiTextMap } from '../../i18n';
import type { AppView } from '../TopNavBar';

export interface UiTourStep {
  id: string;
  selector: string;
  requiredView?: AppView;
  titleKey: keyof UiTextMap;
  bodyKey: keyof UiTextMap;
}

export const UI_TOUR_STEPS: UiTourStep[] = [
  {
    id: 'course',
    selector: '[data-tour="course-switcher"]',
    titleKey: 'tourStepCourseTitle',
    bodyKey: 'tourStepCourseBody'
  },
  {
    id: 'atelier',
    selector: '[data-tour="atelier-workbench"], [data-tour="atelier-workbench-mobile"]',
    requiredView: 'atelier',
    titleKey: 'tourStepAtelierTitle',
    bodyKey: 'tourStepAtelierBody'
  },
  {
    id: 'constellation',
    selector: '[data-tour="nav-constellation"]',
    titleKey: 'tourStepConstellationTitle',
    bodyKey: 'tourStepConstellationBody'
  },
  {
    id: 'exercises',
    selector: '[data-tour="nav-exercises"]',
    titleKey: 'tourStepExercisesTitle',
    bodyKey: 'tourStepExercisesBody'
  },
  {
    id: 'bosses',
    selector: '[data-tour="nav-bosses"]',
    titleKey: 'tourStepBossesTitle',
    bodyKey: 'tourStepBossesBody'
  },
  {
    id: 'progress',
    selector: '[data-tour="nav-progress"]',
    titleKey: 'tourStepProgressTitle',
    bodyKey: 'tourStepProgressBody'
  },
  {
    id: 'helpers',
    selector: '[data-tour="header-helpers"]',
    titleKey: 'tourStepHelpersTitle',
    bodyKey: 'tourStepHelpersBody'
  },
  {
    id: 'settings',
    selector: '[data-tour="header-settings"]',
    titleKey: 'tourStepSettingsTitle',
    bodyKey: 'tourStepSettingsBody'
  }
];
