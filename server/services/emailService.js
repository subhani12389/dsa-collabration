const nodemailer = require('nodemailer');
const { Room, Session } = require('../models/Schemas');

// Create a transporter using environment variables or a default mailtrap mock
const createTransporter = () => {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.ethereal.email',
    port: process.env.SMTP_PORT || 587,
    auth: {
      user: process.env.SMTP_USER || 'mock_user',
      pass: process.env.SMTP_PASS || 'mock_password'
    }
  });
};

const sendWeeklySummary = async () => {
  try {
    const transporter = createTransporter();
    const rooms = await Room.find().populate('members');

    const startOfWeek = new Date();
    startOfWeek.setHours(0,0,0,0);
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());

    for (const room of rooms) {
      // Find all sessions solved in this room this week
      const weeklySessions = await Session.find({
        roomId: room._id,
        endedAt: { $gte: startOfWeek },
        solvedBy: { $exists: true, $not: { $size: 0 } }
      });

      if (weeklySessions.length === 0) continue;

      const problemListHtml = weeklySessions.map((session, index) => {
        return `<li><strong>${session.problem.title}</strong> (${session.problem.difficulty}) - Solved in ${Math.round(session.duration / 60)} minutes</li>`;
      }).join('');

      const emailHtml = `
        <div style="font-family: sans-serif; padding: 20px; background-color: #1e1e2e; color: #f8f8f2; border-radius: 8px;">
          <h2 style="color: #7c6af7;">Weekly Progress Summary for room: ${room.name}</h2>
          <p>Hi team, here is what you accomplished in your DSA Collaboration Room this past week!</p>
          <hr style="border: 1px solid #2a2a3e; margin: 20px 0;"/>
          <h3>Problems Solved (${weeklySessions.length} / Goal: ${room.weeklyGoal}):</h3>
          <ul>
            ${problemListHtml}
          </ul>
          <p>Keep up the consistency! Share your thoughts and solve more problems in your room.</p>
          <footer style="margin-top: 30px; font-size: 12px; color: #a78bfa;">Sent by Antigravity DSA Collaboration Platform</footer>
        </div>
      `;

      // Get email list of members
      const recipientEmails = room.members.map(member => member.email).filter(Boolean);
      if (recipientEmails.length === 0) continue;

      const mailOptions = {
        from: '"DSA Co-Lab" <no-reply@dsacolab.com>',
        to: recipientEmails.join(', '),
        subject: `Weekly DSA Progress - Room: ${room.name}`,
        html: emailHtml
      };

      await transporter.sendMail(mailOptions);
      console.log(`Weekly email summary sent to ${room.name} members.`);
    }
  } catch (error) {
    console.error('Error sending weekly summary emails:', error);
  }
};

module.exports = {
  sendWeeklySummary
};
