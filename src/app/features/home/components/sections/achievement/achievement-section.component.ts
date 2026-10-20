import { Component, inject } from '@angular/core';
import { PortfolioDataService } from '../../../../../core/services/portfolio-data.service';
import { SectionContainerComponent } from '../../../../../shared/layout/section-container/section-container.component';
import { SectionHeaderComponent } from '../../../../../shared/layout/section-header/section-header.component';
import { AchievementCardComponent } from './achievement-card/achievement-card.component';
import { LocalizationService } from '../../../../../core/i18n/localization.service';
import { ScrollRevealDirective } from '../../../../../shared/directives/scroll-reveal.directive';

@Component({
  selector: 'achievement-section',
  imports: [
    SectionContainerComponent,
    SectionHeaderComponent,
    AchievementCardComponent,
    ScrollRevealDirective,
  ],
  templateUrl: './achievement-section.component.html',
})
export class AchievementSectionComponent {
  private readonly portfolioData = inject(PortfolioDataService);
  protected readonly localization = inject(LocalizationService);

  protected readonly achievements = this.portfolioData.achievements;
}
