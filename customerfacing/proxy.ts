import { auth } from '@/lib/auth'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { headers } from 'next/headers'

// define public and api routes

const publicRoutes = [
    '/home',
    '/about',
    '/contact',
    '/login',
    '/register',
]

const apiRoutesPrefix = '/api'

// This function can be marked `async` if using `await` inside
export async function proxy(request: NextRequest) {
    const session = await auth.api.getSession({
        headers: await headers()
    })
    const pathname = request.nextUrl.pathname

    // Check if the request is for a public route or an API route
    if (publicRoutes.includes(pathname) || pathname.startsWith(apiRoutesPrefix)) {
        return NextResponse.next()
    }

    // user is already authenticated, redirect to home page
    if(session) {
        return NextResponse.redirect(new URL('/', request.url))
    }
    // user is not authenticated, redirect to sign-in page
    if (!session) {
        return NextResponse.redirect(new URL("/sign-in", request.url));
    }

    return NextResponse.next()
}

export const config = {
    matcher: [
        //negative match for static files and api routes
        '/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)',
        '/'
    
    ],
}