import path from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import { getEnv } from '../config/env.js';
import { closePool, withTransaction } from './pool.js';
import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);

export async function seedDatabase(): Promise<void> {
  const env = getEnv();
  const passwordHash = await argon2.hash(env.SEED_ADMIN_PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1
  });

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO admins (email, password_hash, full_name, role, is_active)
       VALUES ($1, $2, $3, 'super_admin', TRUE)
       ON CONFLICT (email) DO NOTHING`,
      [env.SEED_ADMIN_EMAIL.toLowerCase(), passwordHash, env.SEED_ADMIN_NAME]
    );

    await client.query(
      `INSERT INTO portal_settings (
        id,
        portal_title,
        welcome_message,
        estimated_total_minutes,
        consent_version,
        consent_title,
        consent_text,
        privacy_notice,
        research_institution,
        research_contact_name,
        research_contact_email,
        research_contact_phone,
        completion_message,
        completion_next_steps,
        withdrawal_instructions,
        data_retention_days
      ) VALUES (
        1,
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15
      )
      ON CONFLICT (id) DO NOTHING`,
      [
        'MMUST DCBT Research Portal',
        'Welcome to the MMUST DCBT research questionnaire portal. Complete the four short questionnaires in order. Your progress saves automatically after each submission.',
        35,
        'v1',
        'Informed Consent Information',
        'Participation in this MMUST research study is voluntary. Your questionnaire responses are collected via Google Forms using a pseudonymous Participant Reference Code so your name and student number remain separate from your answers. Completing these questionnaires does not constitute consent to any subsequent intervention unless separately approved under the study protocol.',
        'Your responses are linked only through your pseudonymous reference code and are not stored inside this portal.',
        'Masinde Muliro University of Science and Technology (MMUST), Kenya',
        'MMUST DCBT Research Team',
        'kelvinmuemah855@gmail.com',
        '0110975075',
        'Thank you for participating in the MMUST DCBT research questionnaire process.',
        'Thank you for completing all four questionnaires. If you have any questions about the study, please reach out to the research team below.',
        'To request withdrawal from future study communications or inquire about your participation record under the approved ethics protocol, please contact the research team and quote your Participant Reference Code.',
        1825
      ]
    );

    const defaultQuestionnaires = [
      {
        sequence_number: 1,
        title: 'Baseline Questionnaire',
        description: 'Initial baseline demographic and background questionnaire.',
        instructions:
          'Please verify that your Participant Reference Code is filled in accurately before submitting the form.',
        estimated_minutes: 10
      },
      {
        sequence_number: 2,
        title: 'Anxiety and Depression Questionnaire',
        description: 'Standardized screening questionnaire for anxiety and depression indicators.',
        instructions:
          'Complete all required sections carefully and submit the form. The next questionnaire unlocks automatically once verified.',
        estimated_minutes: 10
      },
      {
        sequence_number: 3,
        title: 'Questionnaire 3 (Configure Title)',
        description: 'Configure description in Admin > Questionnaires before launching.',
        instructions:
          'Please ensure your Participant Reference Code matches the code shown above before submitting.',
        estimated_minutes: 8
      },
      {
        sequence_number: 4,
        title: 'Questionnaire 4 (Configure Title)',
        description: 'Configure description in Admin > Questionnaires before launching.',
        instructions:
          'Final questionnaire in the MMUST DCBT sequence. After submission is verified, your completion confirmation will appear.',
        estimated_minutes: 7
      }
    ];

    for (const q of defaultQuestionnaires) {
      await client.query(
        `INSERT INTO questionnaires (
          sequence_number, title, google_form_id, google_form_url,
          participant_code_entry_id, participant_code_question,
          description, instructions, estimated_minutes, allow_embed, is_active
        ) VALUES ($1, $2, '', '', '', 'Participant Reference Code', $3, $4, $5, TRUE, TRUE)
        ON CONFLICT (sequence_number) DO NOTHING`,
        [q.sequence_number, q.title, q.description, q.instructions, q.estimated_minutes]
      );
    }
  });

  logger.info('Database seed complete');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMain) {
  seedDatabase()
    .then(() => closePool())
    .catch(async (err: unknown) => {
      logger.error('Database seed failed', {
        error: err instanceof Error ? err.message : String(err)
      });
      await closePool();
      process.exit(1);
    });
}
