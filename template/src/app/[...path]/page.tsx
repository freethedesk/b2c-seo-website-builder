import { contentRoutes } from '@/components/site/SitePages';
import { site } from '@/content/data';

// Every page but home, each at its live path. Only the paths in src/content/ are built.
const routes = contentRoutes(site);
export const dynamicParams = false;
export const generateStaticParams = routes.generateStaticParams;
export const generateMetadata = routes.generateMetadata;
export default routes.Page;
