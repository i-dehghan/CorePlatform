import { html, local } from './helpers.js'
import '../../../packages/web-components/catalog-media.js'
import badge from '../../../tests/browser/design-system.spec.js-snapshots/wcp-badge-rtl-dark-linux.png'
import card from '../../../tests/browser/design-system.spec.js-snapshots/wcp-card-rtl-dark-linux.png'

export const carousel = args => html`<wcp-carousel aria-label=${local(args,'Project updates','تازه‌های پروژه')}>
  <article style="padding:1rem;border:1px solid var(--wcp-border)">${local(args,'Planning complete','برنامه‌ریزی پایان یافت')}</article>
  <article style="padding:1rem;border:1px solid var(--wcp-border)">${local(args,'Review started','بازبینی آغاز شد')}</article>
</wcp-carousel>`
export const gallery = args => html`<wcp-gallery aria-label=${local(args,'Component images','تصویر مؤلفه‌ها')}>
  <img src=${badge} alt=${local(args,'Status badge','نشان وضعیت')} data-thumbnail=${local(args,'Badge','نشان')}>
  <img src=${card} alt=${local(args,'Overview card','کارت نمای کلی')} data-thumbnail=${local(args,'Card','کارت')}>
</wcp-gallery>`
export const compare = args => html`<wcp-compare value="50">
  <div slot="before" style="min-block-size:5rem;padding:.75rem;background:var(--wcp-warning-surface);color:var(--wcp-warning-text)">
    ${local(args,'Before: needs review','پیش از تغییر: نیازمند بازبینی')}
  </div>
  <div slot="after" style="min-block-size:5rem;padding:.75rem;background:var(--wcp-success-surface);color:var(--wcp-success-text)">
    ${local(args,'After: approved','پس از تغییر: تأیید شد')}
  </div>
</wcp-compare>`
