import { TestBed } from '@angular/core/testing';
import { SectionSpyService } from './section-spy.service';

describe('SectionSpyService', () => {
  let service: SectionSpyService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SectionSpyService);
  });

  afterEach(() => service.ngOnDestroy());

  it('defaults active section to home', () => {
    expect(service.activeSection()).toBe('home');
  });

  it('observe with no sections keeps default', () => {
    service.observe(['nonexistent']);
    expect(service.activeSection()).toBe('home');
  });

  it('scrollTo missing section does nothing', () => {
    service.scrollTo('nonexistent');
    expect(service.activeSection()).toBe('home');
  });

  it('disconnect is safe', () => {
    service.disconnect();
    expect(service.activeSection()).toBe('home');
  });
});
