import { DATA } from './i18n';

// The administration opens this same page, out of sight, to draw the pieces and to search them: that way there is only one program to build
if (DATA.studio) void import('./studio');
else void import('./main');
