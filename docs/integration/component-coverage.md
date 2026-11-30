# Design System coverage

فهرست مرجع ۹۳ آیتم در ۱۰ گروه دارد. ماتریس، پوشش کارکردی اولیه را می‌شمارد. برابری همهٔ قابلیت‌های هر آیتم جداگانه بررسی می‌شود. [فهرست PrimeNG](https://primeng.dev/components)

| گروه | معادل‌های موجود |
| --- | --- |
| Form | AutoComplete، CascadeSelect، Checkbox، DatePicker، FloatLabel، IconField، IftaLabel، InputColor، InputGroup، InputMask، InputNumber، InputOtp، InputPassword، InputTags، InputText → Text Field، KeyFilter، Knob، Label، Listbox، RadioButton، Rating، Select، SelectButton، Slider، Textarea، ToggleButton، ToggleSwitch، TreeSelect |
| Button | Button، SpeedDial، SplitButton |
| Data | DataView، OrderList، OrgChart، Paginator، PickList، Table، Timeline، Tree، TreeTable، VirtualScroller |
| Panel | Accordion، Card، Divider، Fieldset، Panel، ScrollArea، Splitter، Stepper، Tabs، Toolbar |
| Overlay | ConfirmDialog، ConfirmPopup، Dialog، Drawer، DynamicDialog، Popover، Tooltip |
| Menu | Breadcrumb، CommandMenu، ContextMenu، Dock، MegaMenu، Menu، Menubar، Sidebar، TieredMenu |
| Messages | Message → Alert، Toast |
| Media | Carousel، Compare، Gallery |
| File | FileUpload |
| Misc | AnimateOnScroll، AutoFocus، Avatar، Badge، Bind، BlockUI، Chip، ClassNames، Fluid، FocusTrap، Inplace، MeterGroup، ProgressBar، ProgressSpinner، Ripple، ScrollTop، Skeleton، StyleClass، Tag، Terminal |

هر ۹۳ مورد مرجع معادل اولیه دارد. Service Status و MultiSelect شمار کاتالوگ WCP را به ۹۵ می‌رسانند. ابزارهای وابسته به Angular رفتارهای متناظر DOM یا CSS دارند.

## دامنهٔ قابلیت‌ها

این ماتریس وجود معادل اولیه را گزارش می‌کند. سازگاری API یا برابری تمام ویژگی‌ها با PrimeNG ارزیابی نشده است. برای نمونه، CascadeSelect دو سطح دارد، InputMask الگوی عددی می‌پذیرد، VirtualScroller با ردیف‌های ارتفاع ثابت کار می‌کند و FileUpload به endpoint متعلق به مصرف‌کننده نیاز دارد. Terminal رویداد متنی را به مصرف‌کننده تحویل می‌دهد. نام‌ها، slotها و رویدادهای هر مؤلفه در Docs خود Storybook آمده‌اند.
