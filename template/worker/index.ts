// Only /api/* reaches the worker: the enquiry form. Its business details are business.ts, built in, so where
// enquiries go is never taken from the visitor.
import { business } from '../src/content/business';
import { ENQUIRY_PATH } from '../src/lib/forms';
import { handleEnquiry, type Env } from './enquiry';

const live = business.live?.mode === 'live';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === ENQUIRY_PATH || pathname === `${ENQUIRY_PATH}/`) {
      return handleEnquiry(request, env, {
        name: business.name,
        url: business.url,
        form: business.enquiryForm,
        forms: live ? business.live?.forms : undefined,
        turnstile: live ? business.live?.turnstileSiteKey?.trim() || undefined : undefined,
      });
    }
    return Response.json({ ok: false, error: 'not_found', message: 'Nothing is here.' }, { status: 404 });
  },
};
