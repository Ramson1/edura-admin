import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_SCHOOL_NAME = 'EDURA';

// Create transporter with Gmail SMTP
const createTransporter = () => {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false, // true for 465, false for other ports
    auth: {
      user: process.env.GMAIL_USER, // Email from environment variable
      pass: process.env.GMAIL_APP_PASSWORD  // App password from environment variable
    }
  });
};

// GET method to check if the API is working
export async function GET() {
  return NextResponse.json({ message: 'Email API is running' });
}

// Read the school identity + fallback inbox from the shared settings row.
async function getSchoolSettings(): Promise<{ adminEmail: string | null; schoolName: string }> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const { data: settings, error } = await supabase
      .from('edura_settings')
      .select('adminEmail, schoolname')
      .limit(1);

    if (error) {
      console.error('Error fetching settings:', error);
      return { adminEmail: null, schoolName: DEFAULT_SCHOOL_NAME };
    }

    const row = settings && settings.length > 0 ? settings[0] : null;
    const schoolName = String(row?.schoolname || '').trim() || DEFAULT_SCHOOL_NAME;
    return { adminEmail: row?.adminEmail || null, schoolName };
  } catch (error) {
    console.error('Error getting settings:', error);
    return { adminEmail: null, schoolName: DEFAULT_SCHOOL_NAME };
  }
}

// Every outgoing mail carries the school name in the subject, the sender
// display name and the body footer so recipients can tell which school sent it.
function brandEmail(
  schoolName: string,
  subject: string,
  message: string
): { subject: string; message: string } {
  const name = String(schoolName || '').trim() || DEFAULT_SCHOOL_NAME;
  const hasNameInSubject = new RegExp(
    name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    'i'
  ).test(String(subject || ''));
  const brandedSubject = hasNameInSubject ? subject : `[${name}] ${subject}`;
  const brandedMessage = new RegExp(
    name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    'i'
  ).test(String(message || ''))
    ? message
    : `${message}\n\n— ${name}`;
  return { subject: brandedSubject, message: brandedMessage };
}

// POST method to send emails
export async function POST(request: Request) {
  try {
    const { subject, message, recipients } = await request.json();

    console.log('📧 [API] Email request received:', { subject, recipients });

    // Validate input
    if (!subject || !message) {
      console.error('❌ [API] Missing required fields');
      return NextResponse.json(
        { error: 'Missing required fields: subject, message' },
        { status: 400 }
      );
    }

    // Check environment variables
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
      console.error('❌ [API] Gmail credentials not configured');
      return NextResponse.json(
        { error: 'Email service not configured. Please set GMAIL_USER and GMAIL_APP_PASSWORD environment variables.' },
        { status: 500 }
      );
    }

    const { adminEmail, schoolName } = await getSchoolSettings();

    let toAddress: string | string[];

    if (recipients && Array.isArray(recipients) && recipients.length > 0) {
      toAddress = recipients.join(', ');
    } else if (recipients && typeof recipients === 'string') {
      toAddress = recipients;
    } else {
      if (!adminEmail) {
        console.error('❌ [API] No recipients configured');
        return NextResponse.json(
          { error: 'No email recipients configured' },
          { status: 500 }
        );
      }
      toAddress = adminEmail;
    }

    const branded = brandEmail(schoolName, subject, message);

    console.log('📧 [API] Sending email to:', toAddress);

    // Create transporter
    const transporter = createTransporter();

    // Define email options
    const mailOptions = {
      from: {
        name: schoolName,
        address: process.env.GMAIL_USER as string,
      },
      to: toAddress,                // Recipient address
      subject: branded.subject,     // Subject line (always carries the school name)
      text: branded.message         // Plain text body
    };

    // Send email
    const info = await transporter.sendMail(mailOptions);

    console.log('✅ [API] Email sent successfully:', info.messageId);

    return NextResponse.json({
      message: 'Email sent successfully',
      messageId: info.messageId
    });
  } catch (error: any) {
    console.error('❌ [API] Error sending email:', error);
    return NextResponse.json(
      { error: 'Failed to send email', details: error.message },
      { status: 500 }
    );
  }
}
