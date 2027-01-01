// Made-up customers and what formhint answered about them on 2027-01-01. Written by scripts/record-sample.mjs.

export const SAMPLE_CSV = "Customer ID,First name,Last name,Street,City,Postcode,Country,Email,Phone\n1001,JANA,KOVÁČOVÁ,Hlvaná 1,Kosice,04001,Slovakia,jana.kovacova@gmial.com,0905 123 456\n1002,Pert,Novák,Vinohradska 12,Praha,12000,Czechia,,+420 601 123 456\n1003,Martin,Horváth,Obchodná 24,Bratislava,811 06,Slovakia,martin.horvath@example,0905 12\n1004,Anna,Kowalska,Marszałkowska 10,Warszawa,00590,Poland,anna.kowalska@example.com,601 234 567\n1005,asdf,asdf,Friedrichstrasse 43,Berlin,10969,Germany,,030 1234567\n1006,Lukas,gruber,Mariahilfer Strasse 77,1060 Wien,,Austria,Lukas.Gruber@FORMHINT.com,\n1007,Mária,Tóthová,Hlavná 1,Košice,81101,Slovakia,,+421 905 123 456\n1008,Claire,Martin,12 rue de Rivoli,Paris,75004,France,,\n1009,Ivan,Kolar,Masarykova 5,Brno,602 00,Czechia,,601123456\n";

/** @type {import("./api.js").Answer[]} */
export const SAMPLE_ANSWERS = [
  {
    "id": 1,
    "address": {
      "status": "suggested",
      "value": {
        "street": "Hlvaná",
        "number": "1",
        "postcode": "040 01",
        "city": "Košice"
      },
      "suggestion": {
        "street": "Hlavná",
        "number": "1",
        "postcode": "040 01",
        "city": "Košice"
      },
      "fixes": [
        "number_split",
        "accents",
        "format",
        "typo"
      ],
      "reasons": [
        "street_unknown"
      ]
    },
    "email": {
      "status": "suggested",
      "value": "jana.kovacova@gmial.com",
      "suggestion": "jana.kovacova@gmail.com",
      "fixes": [
        "typo"
      ],
      "reasons": [
        "disposable"
      ]
    },
    "phone": {
      "status": "fixed",
      "value": "+421905123456",
      "suggestion": null,
      "fixes": [
        "format"
      ],
      "reasons": []
    },
    "first_name": {
      "status": "fixed",
      "value": "Jana",
      "suggestion": null,
      "fixes": [
        "case"
      ],
      "reasons": []
    },
    "last_name": {
      "status": "fixed",
      "value": "Kováčová",
      "suggestion": null,
      "fixes": [
        "case"
      ],
      "reasons": []
    }
  },
  {
    "id": 2,
    "address": {
      "status": "fixed",
      "value": {
        "street": "Vinohradská",
        "number": "12",
        "postcode": "120 00",
        "city": "Praha"
      },
      "suggestion": null,
      "fixes": [
        "number_split",
        "accents",
        "format"
      ],
      "reasons": []
    },
    "phone": {
      "status": "fixed",
      "value": "+420601123456",
      "suggestion": null,
      "fixes": [
        "format"
      ],
      "reasons": []
    },
    "first_name": {
      "status": "suggested",
      "value": "Pert",
      "suggestion": "Petr",
      "fixes": [
        "typo"
      ],
      "reasons": []
    },
    "last_name": {
      "status": "ok",
      "value": "Novák",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    }
  },
  {
    "id": 3,
    "address": {
      "status": "fixed",
      "value": {
        "street": "Obchodná",
        "number": "24",
        "postcode": "811 06",
        "city": "Bratislava"
      },
      "suggestion": null,
      "fixes": [
        "number_split"
      ],
      "reasons": []
    },
    "email": {
      "status": "problem",
      "value": "martin.horvath@example",
      "suggestion": null,
      "fixes": [],
      "reasons": [
        "syntax"
      ]
    },
    "phone": {
      "status": "problem",
      "value": "0905 12",
      "suggestion": null,
      "fixes": [],
      "reasons": [
        "invalid"
      ]
    },
    "first_name": {
      "status": "ok",
      "value": "Martin",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    },
    "last_name": {
      "status": "ok",
      "value": "Horváth",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    }
  },
  {
    "id": 4,
    "address": {
      "status": "fixed",
      "value": {
        "street": "Marszałkowska",
        "number": "10",
        "postcode": "00-590",
        "city": "Warszawa"
      },
      "suggestion": null,
      "fixes": [
        "number_split",
        "format"
      ],
      "reasons": []
    },
    "email": {
      "status": "problem",
      "value": "anna.kowalska@example.com",
      "suggestion": null,
      "fixes": [],
      "reasons": [
        "no_mail"
      ]
    },
    "phone": {
      "status": "fixed",
      "value": "+48601234567",
      "suggestion": null,
      "fixes": [
        "format"
      ],
      "reasons": []
    },
    "first_name": {
      "status": "ok",
      "value": "Anna",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    },
    "last_name": {
      "status": "ok",
      "value": "Kowalska",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    }
  },
  {
    "id": 5,
    "address": {
      "status": "fixed",
      "value": {
        "street": "Friedrichstraße",
        "number": "43",
        "postcode": "10969",
        "city": "Berlin"
      },
      "suggestion": null,
      "fixes": [
        "number_split",
        "accents"
      ],
      "reasons": []
    },
    "phone": {
      "status": "fixed",
      "value": "+49301234567",
      "suggestion": null,
      "fixes": [
        "format"
      ],
      "reasons": []
    },
    "first_name": {
      "status": "problem",
      "value": "asdf",
      "suggestion": null,
      "fixes": [],
      "reasons": [
        "keyboard",
        "same_names"
      ]
    },
    "last_name": {
      "status": "problem",
      "value": "asdf",
      "suggestion": null,
      "fixes": [],
      "reasons": [
        "keyboard",
        "same_names"
      ]
    }
  },
  {
    "id": 6,
    "address": {
      "status": "fixed",
      "value": {
        "street": "Mariahilfer Straße",
        "number": "77",
        "postcode": "1060",
        "city": "Wien"
      },
      "suggestion": null,
      "fixes": [
        "postcode_split",
        "number_split",
        "accents"
      ],
      "reasons": []
    },
    "email": {
      "status": "fixed",
      "value": "Lukas.Gruber@formhint.com",
      "suggestion": null,
      "fixes": [
        "case"
      ],
      "reasons": []
    },
    "first_name": {
      "status": "ok",
      "value": "Lukas",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    },
    "last_name": {
      "status": "fixed",
      "value": "Gruber",
      "suggestion": null,
      "fixes": [
        "case"
      ],
      "reasons": []
    }
  },
  {
    "id": 7,
    "address": {
      "status": "suggested",
      "value": {
        "street": "Hlavná",
        "number": "1",
        "postcode": "811 01",
        "city": "Košice"
      },
      "suggestion": {
        "street": "Hlavná",
        "number": "1",
        "postcode": "040 01",
        "city": "Košice"
      },
      "fixes": [
        "number_split",
        "format",
        "postcode"
      ],
      "reasons": [
        "postcode_mismatch"
      ]
    },
    "phone": {
      "status": "fixed",
      "value": "+421905123456",
      "suggestion": null,
      "fixes": [
        "format"
      ],
      "reasons": []
    },
    "first_name": {
      "status": "ok",
      "value": "Mária",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    },
    "last_name": {
      "status": "ok",
      "value": "Tóthová",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    }
  },
  {
    "id": 8,
    "address": {
      "status": "fixed",
      "value": {
        "street": "Rue de Rivoli",
        "number": "12",
        "postcode": "75004",
        "city": "Paris"
      },
      "suggestion": null,
      "fixes": [
        "number_split",
        "case"
      ],
      "reasons": []
    },
    "first_name": {
      "status": "ok",
      "value": "Claire",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    },
    "last_name": {
      "status": "ok",
      "value": "Martin",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    }
  },
  {
    "id": 9,
    "address": {
      "status": "problem",
      "value": {
        "street": "Masarykova",
        "number": "5",
        "postcode": "602 00",
        "city": "Brno"
      },
      "suggestion": null,
      "fixes": [
        "number_split"
      ],
      "reasons": [
        "number_unknown"
      ]
    },
    "phone": {
      "status": "fixed",
      "value": "+420601123456",
      "suggestion": null,
      "fixes": [
        "format"
      ],
      "reasons": []
    },
    "first_name": {
      "status": "ok",
      "value": "Ivan",
      "suggestion": null,
      "fixes": [],
      "reasons": []
    },
    "last_name": {
      "status": "suggested",
      "value": "Kolar",
      "suggestion": "Kolář",
      "fixes": [
        "accents"
      ],
      "reasons": []
    }
  }
];
