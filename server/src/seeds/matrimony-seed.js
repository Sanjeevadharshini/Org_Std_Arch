import mongoose from 'mongoose';

async function seed() {
  await mongoose.connect('mongodb://127.0.0.1:27017/ttm_message_hub');
  const col = mongoose.connection.db.collection('botflows');

  const seedFlow = {
    name: 'Matrimony 24h Interactive Welcome Flow',
    description: 'Auto-engages registered matrimonial members with profile recommendations, horoscope compatibility, biodata download, and relationship manager follow-ups.',
    applicationId: 'app_ttm_matrimony_service_1aa2c4',
    metaTemplateName: 'matrimony_welcome',
    metaTemplateCategory: 'MARKETING',
    category: 'MARKETING',
    status: 'ACTIVE',
    isDraft: false,
    isActive: true,
    fallbackMessage: '👋 Hello! Thanks for messaging TTM Matrimony. To assist you immediately, please tap one of the interactive options above, or call our customer helpline at +91 98765 43210.',
    buttons: [
      {
        buttonId: 'btn_0_matrimony_url',
        buttonIndex: 0,
        buttonText: 'Visit website',
        buttonType: 'URL',
        actionType: 'SUB_TEMPLATE'
      },
      {
        buttonId: 'btn_1_matrimony_check_profile',
        buttonIndex: 1,
        buttonText: 'Check Matched Profile',
        buttonType: 'QUICK_REPLY',
        actionType: 'SUB_TEMPLATE',
        subTemplate: {
          headerType: 'IMAGE',
          headerMediaUrl: 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?w=800&auto=format&fit=crop',
          bodyText: '✨ {{1}} Compatible Profiles Matched for You! ✨\n\nTop Recommendation:\n👤 Profile: {{2}} (ID: {{3}})\nAge: {{4}} | Profession: {{5}}\nLocation: {{6}}\n\nOther profiles you can check in your dashboard.\nChoose an action below to proceed:',
          footerText: 'Verified Profile • TTM Matrimony',
          variables: ['1', '2', '3', '4', '5', '6'],
          sampleVariables: {
            '1': '5',
            '2': 'Priya Sharma',
            '3': 'TR-9821',
            '4': '26',
            '5': 'Software Engineer',
            '6': 'Bangalore'
          },
          childButtons: [
            {
              buttonId: 'child_next_profile_1',
              buttonText: 'Next Profile',
              actionType: 'QUICK_REPLY',
              subTemplate: {
                headerType: 'IMAGE',
                headerMediaUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&auto=format&fit=crop',
                bodyText: '👤 Profile 2 of {{total_matches}}:\nName: {{candidate_name}} (ID: {{candidate_id}})\nAge / Height: {{age_height}}\nEducation: {{education}}\nOccupation: {{occupation}} ({{location}})\n\nWould you like to express interest or view horoscope details?',
                footerText: 'Verified Member • TTM Matrimony',
                variables: ['total_matches', 'candidate_name', 'candidate_id', 'age_height', 'education', 'occupation', 'location'],
                sampleVariables: {
                  total_matches: '5',
                  candidate_name: 'Divya Krishnan',
                  candidate_id: 'TR-4412',
                  age_height: '25 Yrs, 5\'4"',
                  education: 'M.Tech, BITS Pilani',
                  occupation: 'Data Scientist',
                  location: 'Chennai'
                },
                childButtons: [
                  {
                    buttonId: 'gchild_express_interest_1',
                    buttonText: 'Express Interest',
                    actionType: 'QUICK_REPLY',
                    subTemplate: {
                      headerType: 'TEXT',
                      headerText: 'Interest Sent! 💌',
                      bodyText: '🎉 You have successfully expressed interest in {{candidate_name}}!\n\nOur relationship manager {{manager_name}} will notify the member\'s family and share contact details once accepted.',
                      footerText: 'TTM Matrimony Concierge',
                      variables: ['candidate_name', 'manager_name'],
                      sampleVariables: {
                        candidate_name: 'Divya Krishnan',
                        manager_name: 'Ananya Raman'
                      },
                      childButtons: [
                        {
                          buttonId: 'terminal_dashboard_1',
                          buttonText: 'View Dashboard',
                          actionType: 'URL',
                          targetUrl: 'https://mystage.triunematrimony.com/dashboard'
                        },
                        {
                          buttonId: 'terminal_call_1',
                          buttonText: 'Call Helpline',
                          actionType: 'CALL',
                          targetPhone: '+919876543210'
                        }
                      ]
                    }
                  },
                  {
                    buttonId: 'terminal_browse_matches_1',
                    buttonText: 'View More Profiles',
                    actionType: 'URL',
                    targetUrl: 'https://mystage.triunematrimony.com/matches'
                  },
                  {
                    buttonId: 'terminal_call_manager_1',
                    buttonText: 'Call Manager',
                    actionType: 'CALL',
                    targetPhone: '+919876543210'
                  }
                ]
              }
            },
            {
              buttonId: 'child_more_info_1',
              buttonText: 'More Info',
              actionType: 'QUICK_REPLY',
              subTemplate: {
                headerType: 'DOCUMENT',
                headerMediaUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
                bodyText: '📜 Complete Biodata & Horoscope for {{candidate_name}} (ID: {{candidate_id}}):\n\n🌟 Guna Milan: {{guna_score}}/36 (Compatible Match)\n🪐 Raasi: {{raasi}} | Nakshatram: {{nakshatram}}\n👨‍👩‍👧 Family: Father (Bank Officer), Mother (Homemaker), 1 Brother\n\nClick the document header above to download the full verified biodata PDF.',
                footerText: 'Astrology & ID Verified • TTM Matrimony',
                variables: ['candidate_name', 'candidate_id', 'guna_score', 'raasi', 'nakshatram'],
                sampleVariables: {
                  candidate_name: 'Priya Sharma',
                  candidate_id: 'TR-9821',
                  guna_score: '31',
                  raasi: 'Kanya',
                  nakshatram: 'Hastham'
                },
                childButtons: [
                  {
                    buttonId: 'gchild_meet_req_1',
                    buttonText: 'Request Family Meet',
                    actionType: 'QUICK_REPLY',
                    subTemplate: {
                      headerType: 'TEXT',
                      headerText: 'Family Meet Requested 🤝',
                      bodyText: '🤝 Your request to arrange a mutual family introduction with {{candidate_name}}\'s family has been logged!\n\nReference ID: {{request_ref}}\nOur matrimonial counselor will call you within 24 hours to coordinate dates.',
                      footerText: 'TTM Matrimony Relationship Desk',
                      variables: ['candidate_name', 'request_ref'],
                      sampleVariables: {
                        candidate_name: 'Priya Sharma',
                        request_ref: 'REQ-7740'
                      },
                      childButtons: [
                        {
                          buttonId: 'terminal_portal_1',
                          buttonText: 'Visit Portal',
                          actionType: 'URL',
                          targetUrl: 'https://mystage.triunematrimony.com/portal'
                        },
                        {
                          buttonId: 'terminal_helpline_1',
                          buttonText: 'Helpline',
                          actionType: 'CALL',
                          targetPhone: '+919876543210'
                        }
                      ]
                    }
                  },
                  {
                    buttonId: 'terminal_counselor_call_1',
                    buttonText: 'Call Counselor',
                    actionType: 'CALL',
                    targetPhone: '+919876543210'
                  }
                ]
              }
            }
          ]
        }
      }
    ],
    updatedAt: new Date()
  };

  const res = await col.updateOne(
    { metaTemplateName: 'matrimony_welcome' },
    { $set: seedFlow },
    { upsert: true }
  );

  console.log('SEED_SUCCESS:', res);
  process.exit(0);
}

seed().catch((err) => {
  console.error('SEED_ERROR:', err);
  process.exit(1);
});
