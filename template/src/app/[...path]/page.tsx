import { contentRoutes } from '@/components/site/SitePages';
import { site } from '@/content/data';

const routes = contentRoutes(site);
export const dynamicParams = false;
export const generateStaticParams = routes.generateStaticParams;
export const generateMetadata = routes.generateMetadata;
export default routes.Page;
