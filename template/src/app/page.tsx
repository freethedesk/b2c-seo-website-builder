import { homeRoute } from '@/components/site/SitePages';
import { site } from '@/content/data';

// One-off components, where the plan names any: homeRoute(site, { custom: { Name: Component } }).
const route = homeRoute(site);
export const generateMetadata = route.generateMetadata;
export default route.Page;
