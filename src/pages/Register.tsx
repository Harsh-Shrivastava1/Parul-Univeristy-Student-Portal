import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { resolveNext, rememberNext, withNext } from '../lib/returnTo';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { authService } from '../services/authService';
import { instituteService, type InstituteOption } from '../services/departmentService';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '../components/ui/form';
import {
  Loader2,
  Eye,
  EyeOff,
  AlertCircle,
  Lock,
  Mail,
  Hash,
  Building2,
  Layers,
  User as UserIcon,
  ArrowRight, MailCheck, ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';

const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

const registerSchema = z
  .object({
    fullName: z.string().min(2, 'Please enter your full name'),
    enrollmentNumber: z
      .string()
      .min(4, 'Enter a valid enrollment number')
      .regex(/^[A-Za-z0-9]+$/, 'Enrollment number must be alphanumeric'),
    institute: z.string().min(1, 'Select your institute'),
    department: z.string().min(1, 'Select your department'),
    semester: z.string().min(1, 'Select your semester'),
    email: z.string().regex(/^[A-Za-z0-9._%+-]+@paruluniversity\.ac\.in$/i, 'Use your official Parul University email (@paruluniversity.ac.in)'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
  // The college email is the enrollment number (filled in from it below).
  .refine((data) => data.email.trim().toLowerCase() === `${data.enrollmentNumber.trim().toLowerCase()}@paruluniversity.ac.in`, {
    message: 'Your college email must be your enrollment number @paruluniversity.ac.in',
    path: ['email'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

// Shared input styling — identical to the Login page.
const inputClass =
  'h-11 pl-10 border-zinc-200 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all rounded-xl shadow-sm bg-zinc-50';
const triggerClass =
  'h-11 pl-10 border-zinc-200 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all rounded-xl shadow-sm bg-zinc-50 data-[placeholder]:text-zinc-400';
const iconWrap =
  'absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 group-focus-within:text-blue-600 transition-colors pointer-events-none z-10';
const labelClass = 'text-zinc-700 font-semibold text-xs uppercase tracking-wider';

const Register: React.FC = () => {
  const location = useLocation();
  // Where the student was going (Apply on a public internship). Kept through
  // the verification email so they land there after their first sign in.
  const next = resolveNext(location.search);
  const applying = /^\/internships\/[^/]+\/apply$/.test(next);
  const [isLoading, setIsLoading] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [institutes, setInstitutes] = useState<InstituteOption[]>([]);

  // Institute → academic-department master data (Admin-owned, from the college
  // sheet). Drives the cascading signup dropdowns.
  useEffect(() => {
    let active = true;
    instituteService
      .getInstitutes()
      .then((list) => {
        if (active && list.length) setInstitutes(list);
      })
      .catch(() => {
        /* dropdown stays empty; backend validates anyway */
      });
    return () => {
      active = false;
    };
  }, []);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      enrollmentNumber: '',
      institute: '',
      department: '',
      semester: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  // Departments belong to the selected institute; changing institute resets it.
  // The email is always <enrollment number>@paruluniversity.ac.in.
  const enrollmentValue = form.watch('enrollmentNumber');
  useEffect(() => {
    const e = (enrollmentValue || '').trim();
    form.setValue('email', e ? `${e}@paruluniversity.ac.in` : '', { shouldValidate: form.formState.isSubmitted });
  }, [enrollmentValue, form]);

  const selectedInstitute = form.watch('institute');
  const instituteDepts = institutes.find((i) => i.code === selectedInstitute)?.departments ?? [];

  const onSubmit = async (data: RegisterFormValues) => {
    setIsLoading(true);
    setRegisterError(null);
    try {
      await authService.register({
        fullName: data.fullName,
        enrollmentNumber: data.enrollmentNumber,
        institute: data.institute,
        department: data.department,
        semester: Number(data.semester),
        email: data.email,
        password: data.password,
        ...(next ? { next } : {}),
      });
      if (next) rememberNext(next);
      // No session on signup: the college address has to be proven first, so
      // send them to check their mail rather than into the app.
      setRegisteredEmail(data.email);
    } catch (err) {
      setRegisterError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Signup no longer logs the student in — the college address has to be proven
  // first — so this is where the flow ends until they open the link.
  if (registeredEmail) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] rounded-2xl p-6 sm:p-8 border border-zinc-100 text-center"
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
          <MailCheck className="h-6 w-6 text-emerald-600" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900">Check your email</h2>
        <p className="mt-2 text-sm font-medium leading-relaxed text-zinc-500">
          We sent a verification link to{' '}
          <span className="font-semibold text-zinc-700">{registeredEmail}</span>. Open it to activate
          your account — the link expires in 24 hours.
          {applying ? ' After you sign in, you will go straight to your application form.' : ''}
        </p>
        <Link
          to={withNext('/login', next)}
          className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#1e5bce] hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="w-full bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] rounded-2xl p-6 sm:p-8 border border-zinc-100"
    >
      {/* Mobile Branding (Hidden on large screens) */}
      <div className="flex lg:hidden flex-col items-center mb-6">
        <img src="/parul-university-logo.svg" alt="Parul University — NAAC A++" className="h-10 w-auto max-w-full" />
      </div>

      <div className="mb-6 text-center lg:text-left">
        <h2 className="text-2xl font-bold text-zinc-900 tracking-tight">Create Account</h2>
        <p className="text-zinc-500 text-sm mt-1.5 font-medium">Register for your internship portal account</p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {/* Full Name */}
          <FormField
            control={form.control}
            name="fullName"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={labelClass}>Full Name</FormLabel>
                <FormControl>
                  <div className="relative group">
                    <div className={iconWrap}>
                      <UserIcon size={18} />
                    </div>
                    <Input placeholder="As per university records" {...field} disabled={isLoading} className={inputClass} />
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Enrollment Number */}
          <FormField
            control={form.control}
            name="enrollmentNumber"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={labelClass}>Enrollment Number</FormLabel>
                <FormControl>
                  <div className="relative group">
                    <div className={iconWrap}>
                      <Hash size={18} />
                    </div>
                    <Input placeholder="e.g. 2403031570042" {...field} disabled={isLoading} className={`${inputClass} font-mono`} />
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Institute + Department (cascading, locked after signup).
              Full-width stacked so long institute/department names stay fully
              visible in the select triggers. */}
          <div className="grid grid-cols-1 gap-5">
            <FormField
              control={form.control}
              name="institute"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={labelClass}>Institute</FormLabel>
                  <Select
                    onValueChange={(v) => {
                      field.onChange(v);
                      // departments belong to the institute — reset on change
                      form.setValue('department', '');
                    }}
                    value={field.value}
                    disabled={isLoading}
                  >
                    <FormControl>
                      <div className="relative group">
                        <div className={iconWrap}>
                          <Building2 size={18} />
                        </div>
                        <SelectTrigger className={triggerClass}>
                          <SelectValue placeholder="Select" />
                        </SelectTrigger>
                      </div>
                    </FormControl>
                    <SelectContent className="rounded-xl max-h-64">
                      {institutes.map((i) => (
                        <SelectItem key={i.code} value={i.code}>
                          {i.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="department"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={labelClass}>Department</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value} disabled={isLoading || !selectedInstitute}>
                    <FormControl>
                      <div className="relative group">
                        <div className={iconWrap}>
                          <Building2 size={18} />
                        </div>
                        <SelectTrigger className={triggerClass}>
                          <SelectValue placeholder={selectedInstitute ? 'Select' : 'Institute first'} />
                        </SelectTrigger>
                      </div>
                    </FormControl>
                    <SelectContent className="rounded-xl max-h-64">
                      {instituteDepts.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <p className="text-[11px] text-amber-600 -mt-2">
            ⚠ Please check your institute and department carefully before creating your account.
          </p>

          {/* Semester */}
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="semester"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={labelClass}>Semester</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value} disabled={isLoading}>
                    <FormControl>
                      <div className="relative group">
                        <div className={iconWrap}>
                          <Layers size={18} />
                        </div>
                        <SelectTrigger className={triggerClass}>
                          <SelectValue placeholder="Select" />
                        </SelectTrigger>
                      </div>
                    </FormControl>
                    <SelectContent className="rounded-xl">
                      {SEMESTERS.map((s) => (
                        <SelectItem key={s} value={String(s)}>
                          Semester {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {/* Email */}
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={labelClass}>Email Address</FormLabel>
                <FormControl>
                  <div className="relative group">
                    <div className={iconWrap}>
                      <Mail size={18} />
                    </div>
                    <Input
                      type="email"
                      placeholder="Fills in from your enrollment number"
                      {...field}
                      readOnly
                      tabIndex={-1}
                      title="Your college email is your enrollment number @paruluniversity.ac.in"
                      disabled={isLoading}
                      className={`${inputClass} cursor-default text-zinc-600`}
                    />
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Password + Confirm Password */}
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={labelClass}>Password</FormLabel>
                  <FormControl>
                    <div className="relative group">
                      <div className={iconWrap}>
                        <Lock size={18} />
                      </div>
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        {...field}
                        disabled={isLoading}
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={labelClass}>Confirm Password</FormLabel>
                  <FormControl>
                    <div className="relative group">
                      <div className={iconWrap}>
                        <Lock size={18} />
                      </div>
                      <Input
                        type={showConfirm ? 'text' : 'password'}
                        placeholder="••••••••"
                        {...field}
                        disabled={isLoading}
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm(!showConfirm)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
                        tabIndex={-1}
                      >
                        {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {/* Error */}
          {registerError && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="flex items-start gap-3 p-3.5 bg-red-50 text-red-700 text-sm rounded-xl border border-red-100"
            >
              <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
              <span className="font-medium">
                {registerError}
                {/activat/i.test(registerError) && (
                  <>
                    {' '}
                    <Link to={withNext('/verify-email', next)} className="font-semibold underline underline-offset-2 hover:text-red-800">
                      Resend activation link
                    </Link>
                  </>
                )}
              </span>
            </motion.div>
          )}

          {/* Submit */}
          <Button
            type="submit"
            className="w-full h-12 mt-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-base rounded-xl transition-all duration-300 shadow-sm hover:-translate-y-0.5 group"
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Creating account...
              </>
            ) : (
              <span className="flex items-center justify-center gap-2">
                Create Account
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </span>
            )}
          </Button>

          {/* Sign in link */}
          <p className="text-center text-sm text-zinc-500 font-medium pt-1">
            Already have an account?{' '}
            <Link to={withNext('/login', next)} className="font-semibold text-blue-600 hover:text-blue-700 transition-colors">
              Sign In
            </Link>
          </p>
        </form>
      </Form>
    </motion.div>
  );
};

export default Register;
