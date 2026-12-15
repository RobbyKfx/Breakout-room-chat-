/* data.js - fake data for the breakout room chat prototype, as plain JS objects.
   Loaded before app.js, which reads it from window.APP_DATA. */

window.APP_DATA = {
  event: {
    name: 'Build a Connected Company'
  },

  // Everyone who appears in the prototype. `me` is the signed-in attendee.
  people: {
    me:        { name: 'Julia Brice' },
    roger:     { name: 'Roger Chalmer', role: 'Speaker' },
    helen:     { name: 'Helen Patrick', role: 'Speaker' },
    dana:      { name: 'Dana Weiss', role: 'Moderator' },
    constance: { name: 'Constance Chen' },
    sandra:    { name: 'Sandra Sullivan' },
    james:     { name: 'James Li' },
    celine:    { name: 'Celine Garnier' },
    brian:     { name: 'Brian Dennis' },
    lorie:     { name: 'Lorie Tan' },
    manuel:    { name: 'Manuel Ortega' },
    patrick:   { name: 'Patrick Novak' },
    aisha:     { name: 'Aisha Khan' },
    tom:       { name: 'Tom Becker' },
    mei:       { name: 'Mei Lin' },
    omar:      { name: 'Omar Haddad' },
    nina:      { name: 'Nina Petrova' },
    leo:       { name: 'Leo Martin' },
    ravi:      { name: 'Ravi Shah' }
  },

  // ----- Main room (Live stage) -----
  main: {
    speakers: ['roger', 'helen'],
    participantCount: 128,
    participants: ['roger', 'helen', 'dana', 'me', 'constance', 'sandra', 'james', 'celine', 'brian', 'lorie', 'manuel', 'patrick'],

    chat: [
      { from: 'constance', time: '12:51', text: 'Amazing session so far' },
      { from: 'me',        time: '12:52', text: 'Can we have the recording of this meeting?' },
      { from: 'sandra',    time: '12:52', text: 'Is this being recorded?' },
      { from: 'james',     time: '12:54', text: 'Where can we download the presentation?' },
      { from: 'james',     time: '12:54', text: 'Wow!' },
      { from: 'celine',    time: '12:56', text: 'So excited to be here!' },
      { from: 'brian',     time: '12:58', text: 'When do the breakout rooms start?' },
      { from: 'dana',      time: '12:59', text: 'Breakout rooms open in a minute. You will be assigned to a room.' }
    ],

    // Added to the Live stage chat when the attendee comes back from a breakout room.
    chatWhileAway: [
      { from: 'dana',      time: '13:14', text: 'Welcome back everyone! Each room has two minutes to share.' },
      { from: 'constance', time: '13:15', text: 'Room 4 is ready to go first.' },
      { from: 'sandra',    time: '13:15', text: 'That was a great discussion.' }
    ],

    qna: [
      { from: 'james',  time: '12:40', text: 'Will the slides be shared after the session?', likes: 12, answered: true },
      { from: 'celine', time: '12:47', text: 'How do you measure connection in remote teams?', likes: 7 }
    ],

    pinned: [
      { from: 'dana', time: '12:30', text: 'Agenda: keynote, breakout discussions at 13:00, wrap-up at 13:15.' }
    ]
  },

  // ----- Breakout rooms -----
  // The product supports up to 100 rooms; the prototype shows five.
  breakout: {
    assignedRoom: '1',
    remainingSeconds: 748, // 12:28

    rooms: [
      {
        id: '1',
        name: 'Room 1',
        members: ['lorie', 'manuel', 'patrick', 'me'],
        speaking: 'lorie',
        muted: ['patrick'],
        chat: [
          { from: 'lorie',   time: '13:01', text: 'Hi all! Should we start with a quick round of ideas?' },
          { from: 'manuel',  time: '13:02', text: 'Sure. Mine: a buddy system for the first two weeks.' },
          { from: 'patrick', time: '13:03', text: 'I like that. I would add a weekly team video update.' },
          { from: 'me',      time: '13:04', text: 'Both work together. Who wants to present when we are back?' },
          { from: 'lorie',   time: '13:04', text: 'I can present.' }
        ],
        // Messages that arrive while the prototype is open (seconds after the page loads).
        incoming: [
          { after: 7,  from: 'manuel',  text: 'I am writing our notes in the shared doc.' },
          { after: 16, from: 'patrick', text: 'A few minutes left, let us pick the top idea.' }
        ]
      },
      {
        id: '2',
        name: 'Room 2',
        members: ['aisha', 'tom', 'mei', 'me'],
        speaking: 'tom',
        muted: ['mei'],
        chat: [
          { from: 'aisha', time: '13:01', text: 'Shall we split the question in two parts?' },
          { from: 'tom',   time: '13:03', text: 'Good idea. I will take the first part.' }
        ],
        incoming: [
          { after: 8, from: 'mei', text: 'Welcome Julia! We are on part two.' }
        ]
      },
      {
        id: '3',
        name: 'Room 3',
        members: ['omar', 'nina', 'leo', 'me'],
        speaking: 'nina',
        muted: [],
        chat: [],
        incoming: [
          { after: 8, from: 'omar', text: 'Hi Julia, good to have you here.' }
        ]
      },
      {
        id: '4',
        name: 'Room 4',
        members: ['constance', 'james', 'celine', 'me'],
        speaking: 'constance',
        muted: ['james'],
        chat: [
          { from: 'constance', time: '13:02', text: 'I started a list of ideas in the shared doc.' },
          { from: 'celine',    time: '13:03', text: 'Great. I added two more about onboarding.' },
          { from: 'james',     time: '13:04', text: 'Can someone share the link to the doc again?' }
        ],
        incoming: [
          { after: 8, from: 'celine', text: 'Hi Julia! The doc link is in our notes.' }
        ]
      },
      {
        id: '5',
        name: 'Room 5',
        members: ['sandra', 'brian', 'ravi', 'me'],
        speaking: 'sandra',
        muted: [],
        chat: [
          { from: 'brian',  time: '13:02', text: 'Is anyone taking notes?' },
          { from: 'sandra', time: '13:02', text: 'I am.' }
        ],
        incoming: [
          { after: 8, from: 'ravi', text: 'Welcome Julia.' }
        ]
      }
    ]
  },

  // ----- Moderator view (moderator.html) -----
  // The moderator stays in the main room and reads the rooms' chats in the "Breakout rooms" tab.
  moderator: {
    id: 'dana', // the signed-in person on moderator.html

    // Added to the Live stage chat after the rooms opened.
    mainChat: [
      { from: 'roger', time: '13:01', text: 'Helen and I stay on stage if anyone has questions.' }
    ],

    // Room messages the moderator has not read yet (room id: number of messages).
    unread: { '2': 1, '4': 2 },

    // Messages that arrive in the rooms while the prototype is open (seconds after the page loads).
    incoming: [
      { after: 8,  room: '1', from: 'manuel', time: '13:05', text: 'I am writing our notes in the shared doc.' },
      { after: 16, room: '3', from: 'omar',   time: '13:05', text: 'Hi all, shall we start with the first question?' },
      { after: 26, room: '2', from: 'mei',    time: '13:06', text: 'We are on part two now.' }
    ]
  }
};
