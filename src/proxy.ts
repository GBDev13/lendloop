import { clerkMiddleware } from "@clerk/nextjs/server";

const SIGNED_IN_ROUTES = [
  "/tools",
  "/listings",
  "/requests",
  "/incoming",
  "/admin",
];

// Sends signed-out visitors to sign-in before the app shell renders. This is
// navigation only: the data is protected in the Convex functions.
export default clerkMiddleware(async (auth, request) => {
  const { pathname } = request.nextUrl;
  const needsSignIn = SIGNED_IN_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
  if (needsSignIn) await auth.protect();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
