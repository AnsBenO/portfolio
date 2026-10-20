import { Component, inject } from '@angular/core';
import { ExperienceCardComponent } from './experience-card/experience-card.component';
import { SectionContainerComponent } from '../../../../../shared/layout/section-container/section-container.component';
import { SectionHeaderComponent } from '../../../../../shared/layout/section-header/section-header.component';
import { PortfolioDataService } from '../../../../../core/services/portfolio-data.service';
import { LocalizationService } from '../../../../../core/i18n/localization.service';
import { ScrollRevealDirective } from '../../../../../shared/directives/scroll-reveal.directive';

@Component({
  selector: 'experience-section',
  imports: [
    ExperienceCardComponent,
    SectionContainerComponent,
    SectionHeaderComponent,
    ScrollRevealDirective,
  ],
  templateUrl: './experience-section.component.html',
})
export class ExperienceSectionComponent {
  private readonly portfolioData = inject(PortfolioDataService);
  protected readonly localization = inject(LocalizationService);

  protected readonly experienceHighlights = this.portfolioData.experienceEntries;
}
