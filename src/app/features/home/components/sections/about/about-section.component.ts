import { Component, inject } from '@angular/core';
import { DividerComponent } from '../../../../../shared/layout/divider/divider.component';
import { GridComponent } from '../../../../../shared/layout/grid/grid.component';
import { StackComponent } from '../../../../../shared/layout/stack/stack.component';
import { GlassCardComponent } from '../../../../../shared/ui/glass-card/glass-card.component';
import { TechnologyChipComponent } from '../../../../../shared/ui/technology-chip/technology-chip.component';
import { PortfolioDataService } from '../../../../../core/services/portfolio-data.service';
import { LocalizationService } from '../../../../../core/i18n/localization.service';
import { ScrollRevealDirective } from '../../../../../shared/directives/scroll-reveal.directive';

@Component({
  selector: 'about-section',
  imports: [
    DividerComponent,
    GridComponent,
    StackComponent,
    GlassCardComponent,
    TechnologyChipComponent,
    ScrollRevealDirective,
  ],
  templateUrl: './about-section.component.html',
})
export class AboutSectionComponent {
  private readonly portfolioData = inject(PortfolioDataService);
  protected readonly localization = inject(LocalizationService);

  protected readonly basics = this.portfolioData.basics;
  protected readonly topTechnologies = this.portfolioData.topTechnologies;
  protected readonly profileFacts = this.portfolioData.aboutFacts;
}
