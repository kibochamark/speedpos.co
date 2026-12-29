## data fetching
always fetch data using server actions and server pages
why? this allows use to invalidate data using functions like revalidatePath or revalidateTag

## data drilling
always pass data from a server page to a client page as props and wrap each client component that does this in a suspense boundary for lazy loading.

## error handling and loading of data
on the client side use tanstack query functions like usemutation 
on the server side always wrap components with a suspense boundary

## forms
use formik and yup for form validation alongside the useFormik hook.Never use the Formik component.
