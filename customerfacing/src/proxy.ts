import { auth } from '@/lib/auth'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { headers } from 'next/headers'

// define public and api routes

const publicRoutes = [
    '/sign-in',
    '/forgot-password',
    '/reset-password',
    '/terms',
    '/privacy',
    "/"
]

const apiRoutesPrefix = '/api'

// This function can be marked `async` if using `await` inside
export async function proxy(request: NextRequest) {
    const session = await auth.api.getSession({
        headers: await headers()
    })
    const pathname = request.nextUrl.pathname

    // console.log('pathname', pathname)
    // console.log('session', session)
    // console.log('is public route', publicRoutes.includes(pathname))

    if (pathname === '/sign-in' && session) {
        // if the user is already signed in, redirect them to the home page
        return NextResponse.redirect(new URL("/", request.url));
    }
    // Check if the request is for a public route or an API route
    if (publicRoutes.includes(pathname) || pathname.startsWith(apiRoutesPrefix)) {
        return NextResponse.next()
    }

    

    // protected route, no session - send them to sign in
    if (!session) {
        return NextResponse.redirect(new URL("/sign-in", request.url));
    }

    // protected route, has a session - let them through
    return NextResponse.next()
}

export const config = {
    matcher: [
        //negative match for static files and api routes
        '/((?!api|_next/static|_next/image|favicon\\.ico|sitemap\\.xml|robots\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?|ttf)$).*)',
        '/',
        '/me'

    ],
}